import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../../lib/errors';
import { createOpenAIProvider } from './openai';

const { createMock, getProviderApiKey } = vi.hoisted(() => ({
  createMock: vi.fn(),
  getProviderApiKey: vi.fn(),
}));

vi.mock('openai', () => ({
  // Vitest 4: mocks used with `new` must be function/class, not arrow implementations.
  default: vi.fn().mockImplementation(function MockOpenAI(this: {
    chat: { completions: { create: typeof createMock } };
  }) {
    this.chat = {
      completions: {
        create: createMock,
      },
    };
  }),
}));

vi.mock('../apiKeyService', () => ({
  getProviderApiKey: (...args: unknown[]) => getProviderApiKey(...args),
}));

describe('createOpenAIProvider', () => {
  beforeEach(() => {
    createMock.mockReset();
    getProviderApiKey.mockReset();
    getProviderApiKey.mockResolvedValue('sk-test');
    createOpenAIProvider().reset?.();
  });

  it.each([
    undefined,
    'https://api.openai.com/v1',
    'https://api.openai.com./v1',
    'https://eu.api.openai.com/v1',
  ])('never sends a key of OpenRouter to OpenAI (%s)', async (baseURL) => {
    getProviderApiKey.mockResolvedValue('sk-or-v1-0123456789abcdef0123');
    const provider = createOpenAIProvider();
    const requests = [
      provider.generateContent({ model: 'gpt-5', prompt: 'x', baseURL }),
      provider.testConnection?.(baseURL),
      provider.listModels?.({ baseURL }),
    ];
    for (const request of requests) {
      await expect(request).rejects.toMatchObject({ code: 'PROVIDER_AUTH' });
    }
    expect(createMock).not.toHaveBeenCalled();
  });

  it('still sends it to the address of OpenRouter', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-v1-0123456789abcdef0123');
    createMock.mockResolvedValueOnce({
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
    });
    const provider = createOpenAIProvider();
    const request = { model: 'x', prompt: 'x', baseURL: 'https://openrouter.ai/api/v1' };
    expect((await provider.generateContent(request)).text).toBe('ok');
  });

  it('generates content', async () => {
    createMock.mockResolvedValueOnce({
      choices: [{ message: { content: '{"answer": 42}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });

    const provider = createOpenAIProvider();
    const response = await provider.generateContent({
      model: 'gpt-5',
      prompt: 'hello',
      json: true,
      maxOutputTokens: 256,
      baseURL: 'https://api.openai.com/v1',
    });

    expect(response.text).toBe('{"answer": 42}');
    expect(response.usage?.totalTokens).toBe(15);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-5',
        max_completion_tokens: 256,
        response_format: { type: 'json_object' },
      }),
      expect.objectContaining({ signal: undefined }),
    );
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('max_tokens');
  });

  it.each(['gpt-6.2-sol', 'openai/gpt-6.2-sol'])(
    'sends %s an effort instead of a temperature, also when streaming and in chats',
    async (model) => {
      createMock.mockImplementation(async (body: { stream?: boolean }) =>
        body.stream
          ? {
              [Symbol.asyncIterator]: async function* () {
                yield { choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] };
              },
            }
          : { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] },
      );
      const provider = createOpenAIProvider();
      const request = { model, prompt: 'x', temperature: 0.2, maxOutputTokens: 64 };
      await provider.generateContent({ ...request, effort: 'medium' });
      for await (const _chunk of provider.generateContentStream(request)) {
        // drain
      }
      const session = await provider.createChatSession({ model, temperature: 0.2 });
      await session.sendMessageStream({ message: 'x' });

      const bodies = createMock.mock.calls.map(([body]) => body);
      expect(bodies.map((body) => body.reasoning_effort)).toEqual(['medium', 'low', 'low']);
      expect(bodies[0]).toMatchObject({ max_completion_tokens: 64 });
      for (const body of bodies) {
        expect(body).not.toHaveProperty('temperature');
        expect(body).not.toHaveProperty('max_tokens');
      }
      createMock.mockReset();
    },
  );

  it('tells a missing model from an invalid key', () => {
    const provider = createOpenAIProvider();
    expect(provider.mapError({ status: 404 })).toMatchObject({
      code: 'PROVIDER_MODEL_UNAVAILABLE',
      retryable: false,
    });
    expect(provider.mapError({ status: 403, code: 'model_not_found' }).code).toBe(
      'PROVIDER_MODEL_UNAVAILABLE',
    );
    expect(provider.mapError({ status: 401 }).code).toBe('PROVIDER_AUTH');
  });

  it('keeps max_tokens for legacy chat models', async () => {
    createMock.mockResolvedValueOnce({
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
    });

    const provider = createOpenAIProvider();
    await provider.generateContent({
      model: 'gpt-4.1-mini',
      prompt: 'hello',
      maxOutputTokens: 128,
    });

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4.1-mini',
        max_tokens: 128,
      }),
      expect.anything(),
    );
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('max_completion_tokens');
  });

  it('streams content', async () => {
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { choices: [{ delta: { content: 'hi' } }] };
        yield { choices: [{ delta: { content: ' there' }, finish_reason: 'stop' }] };
      },
    });

    const provider = createOpenAIProvider();
    const chunks: string[] = [];
    for await (const chunk of provider.generateContentStream({ model: 'gpt-5', prompt: 'hello' })) {
      if (chunk.text) chunks.push(chunk.text);
    }
    expect(chunks).toEqual(['hi', ' there']);
  });

  it('maps 401 to PROVIDER_AUTH', () => {
    const provider = createOpenAIProvider();
    const error = provider.mapError({ status: 401, message: 'Unauthorized' });
    expect(error.code).toBe('PROVIDER_AUTH');
    expect(error.status).toBe(401);
  });

  it('maps 429 to PROVIDER_RATE_LIMIT', () => {
    const provider = createOpenAIProvider();
    const error = provider.mapError({ status: 429, message: 'Rate limited' });
    expect(error.code).toBe('PROVIDER_RATE_LIMIT');
    expect(error.retryable).toBe(true);
  });

  it('aborts are not retried by the provider', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    createMock.mockRejectedValueOnce(abortError);
    const provider = createOpenAIProvider();
    const controller = new AbortController();
    controller.abort();
    await expect(
      provider.generateContent({ model: 'gpt-5', prompt: 'x', signal: controller.signal }),
    ).rejects.toBe(abortError);
  });

  it('throws NO_API_KEY when vault is empty', async () => {
    getProviderApiKey.mockResolvedValueOnce(null);
    const provider = createOpenAIProvider();
    await expect(provider.generateContent({ model: 'gpt-5', prompt: 'x' })).rejects.toMatchObject({
      code: 'NO_API_KEY',
    });
  });

  it('uses max_completion_tokens for gpt-4o family', async () => {
    createMock.mockResolvedValueOnce({
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
    });
    const provider = createOpenAIProvider();
    await provider.generateContent({
      model: 'gpt-4o-mini',
      prompt: 'hello',
      maxOutputTokens: 64,
    });
    expect(createMock.mock.calls[0][0]).toMatchObject({ max_completion_tokens: 64 });
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('max_tokens');
  });

  it('maps insufficient_quota and abort errors', () => {
    const provider = createOpenAIProvider();
    expect(
      provider.mapError({
        error: { code: 'insufficient_quota', message: 'billing' },
      }).code,
    ).toBe('PROVIDER_QUOTA');
    expect(provider.mapError({ error: { code: 'rate_limit_exceeded' } }).code).toBe(
      'PROVIDER_RATE_LIMIT',
    );
    // Provider adapters map AbortError → PROVIDER_UNAVAILABLE (non-retryable).
    // STREAM_ABORTED is stamped at the geminiService façade, not in mapError.
    const abort = new DOMException('Aborted', 'AbortError');
    expect(provider.mapError(abort)).toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      retryable: false,
    });
    class APIUserAbortError extends Error {
      constructor() {
        super('Request was aborted.');
      }
    }
    expect(provider.mapError(new APIUserAbortError())).toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      retryable: false,
    });
    const existing = new AppError({ code: 'PROVIDER_AUTH', message: 'x', retryable: false });
    expect(provider.mapError(existing)).toBe(existing);
  });

  it('creates a chat session and streams replies', async () => {
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { choices: [{ delta: { content: 'hi' }, finish_reason: 'stop' }] };
      },
    });
    const provider = createOpenAIProvider();
    const session = await provider.createChatSession({
      model: 'gpt-5',
      system: 'sys',
      history: [
        { role: 'user', text: 'u' },
        { role: 'model', text: 'm' },
      ],
      baseURL: 'https://openrouter.ai/api/v1',
    });
    const chunks: string[] = [];
    for await (const chunk of await session.sendMessageStream({ message: 'next' })) {
      if (chunk.text) chunks.push(chunk.text);
    }
    expect(chunks).toEqual(['hi']);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-5',
        stream: true,
        messages: expect.arrayContaining([
          { role: 'system', content: 'sys' },
          { role: 'user', content: 'u' },
          { role: 'assistant', content: 'm' },
          { role: 'user', content: 'next' },
        ]),
      }),
      expect.anything(),
    );
  });

  it('keeps multi-turn chat context across three sends', async () => {
    const replies = ['r1', 'r2', 'r3'];
    for (const reply of replies) {
      createMock.mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: reply }, finish_reason: 'stop' }] };
        },
      });
    }
    const provider = createOpenAIProvider();
    const session = await provider.createChatSession({
      model: 'gpt-5',
      system: 'sys',
      baseURL: 'https://api.openai.com/v1',
    });

    for (const message of ['t1', 't2', 't3']) {
      for await (const _chunk of await session.sendMessageStream({ message })) {
        // drain
      }
    }

    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[2][0].messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 't1' },
      { role: 'assistant', content: 'r1' },
      { role: 'user', content: 't2' },
      { role: 'assistant', content: 'r2' },
      { role: 'user', content: 't3' },
    ]);
  });

  it('does not commit history after a mid-stream failure', async () => {
    createMock
      .mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] };
        },
      })
      .mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: 'partial' } }] };
          throw new Error('stream broken');
        },
      })
      .mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: 'recovered' }, finish_reason: 'stop' }] };
        },
      });

    const provider = createOpenAIProvider();
    const session = await provider.createChatSession({
      model: 'gpt-5',
      system: 'sys',
      baseURL: 'https://api.openai.com/v1',
    });

    for await (const _chunk of await session.sendMessageStream({ message: 't1' })) {
      // drain
    }
    await expect(
      (async () => {
        for await (const _chunk of await session.sendMessageStream({ message: 'bad' })) {
          // drain
        }
      })(),
    ).rejects.toThrow(/stream broken/);

    for await (const _chunk of await session.sendMessageStream({ message: 't3' })) {
      // drain
    }

    expect(createMock.mock.calls[2][0].messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 't1' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 't3' },
    ]);
  });

  it('testConnection pings a cheap model', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: 'p' } }] });
    const provider = createOpenAIProvider();
    await expect(provider.testConnection!('https://api.openai.com/v1')).resolves.toBe(true);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-6-luna',
        messages: [{ role: 'user', content: 'ping' }],
        max_completion_tokens: 256,
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('exposes jsonObjectMode capability without native schema', () => {
    const provider = createOpenAIProvider();
    expect(provider.capabilities.supportsCustomBaseUrl).toBe(true);
    expect(provider.capabilities.structuredOutput.jsonObjectMode).toBe(true);
    expect(provider.capabilities.structuredOutput.nativeJsonSchema).toBe(false);
  });

  describe('incomplete, refused, silent and empty answers (#604)', () => {
    const streamOf = (...chunks: unknown[]) => ({
      controller: new AbortController(),
      async *[Symbol.asyncIterator]() {
        await Promise.resolve();
        for (const chunk of chunks) yield chunk;
      },
    });

    it.each<[{ finish_reason?: string | null; refusal?: string }, string]>([
      [{ finish_reason: 'length' }, 'PROVIDER_CUT_OFF'],
      [{ finish_reason: 'content_filter' }, 'PROVIDER_REFUSED'],
      [{ finish_reason: 'stop', refusal: 'I cannot comply.' }, 'PROVIDER_REFUSED'],
      [{ finish_reason: null }, 'PROVIDER_INTERRUPTED'],
      [{ finish_reason: 'unexpected_reason' }, 'PROVIDER_INTERRUPTED'],
    ])('rejects single and streamed answers with %o as %s', async (ending, code) => {
      const provider = createOpenAIProvider();
      createMock.mockResolvedValueOnce({
        choices: [
          {
            message: { content: 'partial', refusal: ending.refusal },
            finish_reason: ending.finish_reason,
          },
        ],
      });
      await expect(provider.generateContent({ model: 'gpt-5', prompt: 'x' })).rejects.toMatchObject(
        {
          name: 'AppError',
          code,
        },
      );

      createMock.mockResolvedValueOnce(
        streamOf(
          { choices: [{ delta: { content: 'part' } }] },
          {
            choices: [{ delta: { refusal: ending.refusal }, finish_reason: ending.finish_reason }],
          },
        ),
      );
      const parts: string[] = [];
      await expect(
        (async () => {
          for await (const chunk of provider.generateContentStream({
            model: 'gpt-5',
            prompt: 'x',
          })) {
            if (chunk.text) parts.push(chunk.text);
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code });
      expect(parts).toEqual(['part']);
    });

    it('rejects a stream that ends without a finish reason and does not commit broken chat turns', async () => {
      const provider = createOpenAIProvider();
      createMock.mockResolvedValueOnce(streamOf({ choices: [{ delta: { content: 'half' } }] }));
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'gpt-5',
            prompt: 'x',
          })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });

      createMock
        .mockResolvedValueOnce(streamOf({ choices: [{ delta: { content: 'half' } }] }))
        .mockResolvedValueOnce(
          streamOf(
            { choices: [{ delta: { content: 'ok' } }] },
            { choices: [{ delta: {}, finish_reason: 'stop' }] },
          ),
        );
      const session = await provider.createChatSession({ model: 'gpt-5', system: 'sys' });
      await expect(
        (async () => {
          for await (const _chunk of await session.sendMessageStream({ message: 'broken' })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });
      for await (const _chunk of await session.sendMessageStream({ message: 'next' })) {
        // drain
      }
      expect(createMock.mock.calls[2][0].messages).toEqual([
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'next' },
      ]);
    });

    it('rejects empty single and streamed answers', async () => {
      const provider = createOpenAIProvider();
      createMock.mockResolvedValueOnce({
        choices: [{ message: { content: '  \n' }, finish_reason: 'stop' }],
      });
      await expect(provider.generateContent({ model: 'gpt-5', prompt: 'x' })).rejects.toMatchObject(
        {
          name: 'AppError',
          code: 'PROVIDER_EMPTY',
        },
      );

      createMock.mockResolvedValueOnce(
        streamOf({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
      );
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'gpt-5',
            prompt: 'x',
          })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_EMPTY' });
    });

    it('aborts and throws PROVIDER_SILENT when a stream stops sending for 90s', async () => {
      vi.useFakeTimers();
      try {
        const controller = new AbortController();
        createMock.mockResolvedValueOnce({
          controller,
          async *[Symbol.asyncIterator]() {
            yield { choices: [{ delta: { content: 'part' } }] };
            await new Promise<void>(() => {});
          },
        });
        const provider = createOpenAIProvider();
        const iter = provider.generateContentStream({ model: 'gpt-5', prompt: 'x' });
        expect(await iter.next()).toMatchObject({ value: { text: 'part' } });
        let settled = false;
        const pending = iter
          .next()
          .catch((reason: unknown) => reason)
          .finally(() => {
            settled = true;
          });
        await vi.advanceTimersByTimeAsync(89_000);
        expect(settled).toBe(false);
        expect(controller.signal.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(await pending).toMatchObject({ name: 'AppError', code: 'PROVIDER_SILENT' });
        expect(controller.signal.aborted).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('aborts stream setup if the first-part deadline expires before the stream opens', async () => {
      vi.useFakeTimers();
      try {
        let setupSignal: AbortSignal | undefined;
        createMock.mockImplementationOnce((_body: unknown, opts?: { signal?: AbortSignal }) => {
          setupSignal = opts?.signal;
          return new Promise((_resolve, reject) => {
            opts?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        });
        const provider = createOpenAIProvider();
        const iter = provider.generateContentStream({ model: 'gpt-5', prompt: 'x' });
        let settled = false;
        const pending = iter
          .next()
          .catch((reason: unknown) => reason)
          .finally(() => {
            settled = true;
          });
        await vi.advanceTimersByTimeAsync(299_000);
        expect(settled).toBe(false);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(await pending).toMatchObject({ name: 'AppError', code: 'PROVIDER_SILENT' });
        expect(setupSignal?.aborted).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('closes the inner reader and aborts the request when a chat consumer stops early', async () => {
      const streamController = new AbortController();
      let requestSignal: AbortSignal | undefined;
      createMock.mockImplementationOnce((_body: unknown, opts?: { signal?: AbortSignal }) => {
        requestSignal = opts?.signal;
        return Promise.resolve({
          controller: streamController,
          async *[Symbol.asyncIterator]() {
            yield { choices: [{ delta: { content: 'first' } }] };
            yield { choices: [{ delta: { content: 'second' }, finish_reason: 'stop' }] };
          },
        });
      });
      const provider = createOpenAIProvider();
      const chat = await provider.createChatSession({ model: 'gpt-5' });
      const stream = await chat.sendMessageStream({ message: 'hi' });
      const received: string[] = [];
      for await (const chunk of stream) {
        if (chunk.text) received.push(chunk.text);
        break;
      }
      expect(received).toEqual(['first']);
      expect(streamController.signal.aborted).toBe(true);
      expect(requestSignal?.aborted).toBe(true);
    });

    it('maps inherited prototype property names as unrecognized finish reasons to PROVIDER_INTERRUPTED', async () => {
      createMock.mockResolvedValueOnce({
        choices: [{ message: { content: 'partial' }, finish_reason: 'constructor' }],
      });
      const provider = createOpenAIProvider();
      await expect(provider.generateContent({ model: 'gpt-5', prompt: 'x' })).rejects.toMatchObject(
        { name: 'AppError', code: 'PROVIDER_INTERRUPTED' },
      );
    });
  });
});
