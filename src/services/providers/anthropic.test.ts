import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../../lib/errors';
import { createAnthropicProvider } from './anthropic';

const { createMock, getProviderApiKey } = vi.hoisted(() => ({
  createMock: vi.fn(),
  getProviderApiKey: vi.fn(),
}));

vi.mock('@anthropic-ai/sdk', () => ({
  // Vitest 4: mocks used with `new` must be function/class, not arrow implementations.
  default: vi.fn().mockImplementation(function MockAnthropic(this: {
    messages: { create: typeof createMock };
  }) {
    this.messages = {
      create: createMock,
    };
  }),
}));

vi.mock('../apiKeyService', () => ({
  getProviderApiKey: (...args: unknown[]) => getProviderApiKey(...args),
}));

describe('createAnthropicProvider', () => {
  beforeEach(() => {
    createMock.mockReset();
    getProviderApiKey.mockReset();
    getProviderApiKey.mockResolvedValue('sk-ant-test');
    createAnthropicProvider().reset?.();
  });

  it('generates content', async () => {
    createMock.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"answer": 42}' }],
      stop_reason: 'end_turn',
    });

    const provider = createAnthropicProvider();
    const response = await provider.generateContent({
      model: 'claude-sonnet-4-5',
      prompt: 'hello',
      json: true,
      baseURL: 'https://api.anthropic.com',
    });

    expect(response.text).toBe('{"answer": 42}');
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-sonnet-4-5',
        system: expect.stringContaining('valid JSON only'),
      }),
      expect.objectContaining({ signal: undefined }),
    );
  });

  it('streams content', async () => {
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } };
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: ' there' } };
        yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
        yield { type: 'message_stop' };
      },
    });

    const provider = createAnthropicProvider();
    const chunks: string[] = [];
    for await (const chunk of provider.generateContentStream({
      model: 'claude-sonnet-4-5',
      prompt: 'hello',
    })) {
      if (chunk.text) chunks.push(chunk.text);
    }
    expect(chunks).toEqual(['hi', ' there']);
  });

  it('maps 401 to PROVIDER_AUTH', () => {
    const provider = createAnthropicProvider();
    const error = provider.mapError({ status: 401, message: 'Unauthorized' });
    expect(error.code).toBe('PROVIDER_AUTH');
    expect(error.status).toBe(401);
  });

  it('maps 429 to PROVIDER_RATE_LIMIT', () => {
    const provider = createAnthropicProvider();
    const error = provider.mapError({ status: 429, message: 'Rate limited' });
    expect(error.code).toBe('PROVIDER_RATE_LIMIT');
    expect(error.retryable).toBe(true);
  });

  it('aborts are not retried by the provider', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    createMock.mockRejectedValueOnce(abortError);
    const provider = createAnthropicProvider();
    const controller = new AbortController();
    controller.abort();
    await expect(
      provider.generateContent({
        model: 'claude-sonnet-4-5',
        prompt: 'x',
        signal: controller.signal,
      }),
    ).rejects.toBe(abortError);
  });

  it('throws NO_API_KEY when vault is empty', async () => {
    getProviderApiKey.mockResolvedValueOnce(null);
    const provider = createAnthropicProvider();
    await expect(
      provider.generateContent({ model: 'claude-sonnet-4-5', prompt: 'x' }),
    ).rejects.toMatchObject({ code: 'NO_API_KEY' });
  });

  it('maps rate_limit_error type, quota message, and abort', () => {
    const provider = createAnthropicProvider();
    expect(provider.mapError({ error: { type: 'rate_limit_error', message: 'slow' } }).code).toBe(
      'PROVIDER_RATE_LIMIT',
    );
    expect(provider.mapError({ message: 'quota exceeded' }).code).toBe('PROVIDER_QUOTA');
    expect(provider.mapError({ status: 403, message: 'forbidden' }).code).toBe(
      'PROVIDER_UNAVAILABLE',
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

  it('sends newer models an effort and room to think, but no temperature', async () => {
    createMock.mockImplementation(async (body: { stream?: boolean }) =>
      body.stream
        ? {
            [Symbol.asyncIterator]: async function* () {
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } };
              yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
            },
          }
        : { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' },
    );
    const provider = createAnthropicProvider();
    const request = { model: 'claude-sonnet-5-6', prompt: 'x', temperature: 0.2 };
    await provider.generateContent({ ...request, effort: 'medium' });
    for await (const _chunk of provider.generateContentStream(request)) {
      // drain
    }
    const session = await provider.createChatSession(request);
    for await (const _chunk of await session.sendMessageStream({ message: 'x' })) {
      // drain
    }

    const bodies = createMock.mock.calls.map(([body]) => body);
    expect(bodies.map((body) => body.output_config)).toEqual([
      { effort: 'medium' },
      { effort: 'low' },
      { effort: 'low' },
    ]);
    for (const body of bodies) {
      expect(body).not.toHaveProperty('temperature');
      expect(body.max_tokens).toBeGreaterThanOrEqual(16_000);
    }
    createMock.mockReset();
  });

  it('keeps the temperature for models that accept it', async () => {
    createMock.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'ok' }],
      stop_reason: 'end_turn',
    });
    await createAnthropicProvider().generateContent({
      model: 'claude-haiku-4-5',
      prompt: 'x',
      temperature: 0.2,
    });
    expect(createMock.mock.calls[0][0]).toMatchObject({ temperature: 0.2 });
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('output_config');
  });

  it('tells a missing model from an invalid key', () => {
    const provider = createAnthropicProvider();
    expect(provider.mapError({ status: 404 })).toMatchObject({
      code: 'PROVIDER_MODEL_UNAVAILABLE',
      retryable: false,
    });
    expect(provider.mapError({ status: 401 }).code).toBe('PROVIDER_AUTH');
  });

  it('joins text blocks and ignores non-text content', async () => {
    createMock.mockResolvedValueOnce({
      content: [
        { type: 'text', text: 'hello ' },
        { type: 'tool_use', id: 't1' },
        { type: 'text', text: 'world' },
      ],
      stop_reason: 'end_turn',
    });
    const provider = createAnthropicProvider();
    const response = await provider.generateContent({
      model: 'claude-sonnet-4-5',
      prompt: 'x',
    });
    expect(response.text).toBe('hello world');
  });

  it('creates a chat session and streams deltas', async () => {
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } };
        yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
        yield { type: 'message_stop' };
      },
    });
    const provider = createAnthropicProvider();
    const session = await provider.createChatSession({
      model: 'claude-sonnet-4-5',
      system: 'sys',
      history: [{ role: 'user', text: 'hi' }],
      baseURL: 'https://api.anthropic.com',
    });
    const chunks: string[] = [];
    for await (const chunk of await session.sendMessageStream({ message: 'next' })) {
      if (chunk.text) chunks.push(chunk.text);
    }
    expect(chunks).toEqual(['ok']);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-sonnet-4-5',
        stream: true,
        system: 'sys',
        messages: [
          { role: 'user', content: 'hi' },
          { role: 'user', content: 'next' },
        ],
      }),
      expect.anything(),
    );
  });

  it('keeps multi-turn chat context across three sends', async () => {
    const replies = ['r1', 'r2', 'r3'];
    for (const reply of replies) {
      createMock.mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: reply } };
          yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
          yield { type: 'message_stop' };
        },
      });
    }
    const provider = createAnthropicProvider();
    const session = await provider.createChatSession({
      model: 'claude-sonnet-4-5',
      system: 'sys',
      baseURL: 'https://api.anthropic.com',
    });

    for (const message of ['t1', 't2', 't3']) {
      for await (const _chunk of await session.sendMessageStream({ message })) {
        // drain
      }
    }

    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[2][0].messages).toEqual([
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
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } };
          yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
          yield { type: 'message_stop' };
        },
      })
      .mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'partial' } };
          throw new Error('stream broken');
        },
      })
      .mockResolvedValueOnce({
        [Symbol.asyncIterator]: async function* () {
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'recovered' } };
          yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
          yield { type: 'message_stop' };
        },
      });

    const provider = createAnthropicProvider();
    const session = await provider.createChatSession({
      model: 'claude-sonnet-4-5',
      system: 'sys',
      baseURL: 'https://api.anthropic.com',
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
      { role: 'user', content: 't1' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 't3' },
    ]);
  });

  it('testConnection pings haiku', async () => {
    createMock.mockResolvedValueOnce({ content: [{ type: 'text', text: 'p' }] });
    const provider = createAnthropicProvider();
    await expect(provider.testConnection!('https://api.anthropic.com')).resolves.toBe(true);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-haiku-5-5',
        max_tokens: 1,
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('exposes custom base URL + jsonObjectMode capabilities', () => {
    const provider = createAnthropicProvider();
    expect(provider.capabilities.supportsCustomBaseUrl).toBe(true);
    expect(provider.capabilities.structuredOutput.jsonObjectMode).toBe(true);
    expect(provider.capabilities.structuredOutput.nativeJsonSchema).toBe(false);
  });

  describe('incomplete, refused, silent and empty answers (#604)', () => {
    const streamOf = (...events: unknown[]) => ({
      controller: new AbortController(),
      async *[Symbol.asyncIterator]() {
        await Promise.resolve();
        for (const event of events) yield event;
      },
    });

    it.each<[string | null | undefined, string]>([
      ['max_tokens', 'PROVIDER_CUT_OFF'],
      ['model_context_window_exceeded', 'PROVIDER_CUT_OFF'],
      ['refusal', 'PROVIDER_REFUSED'],
      ['pause_turn', 'PROVIDER_INTERRUPTED'],
      [null, 'PROVIDER_INTERRUPTED'],
      ['unexpected_stop', 'PROVIDER_INTERRUPTED'],
    ])(
      'rejects single and streamed answers with stop_reason %s as %s',
      async (stopReason, code) => {
        const provider = createAnthropicProvider();
        createMock.mockResolvedValueOnce({
          content: [{ type: 'text', text: 'partial' }],
          stop_reason: stopReason,
        });
        await expect(
          provider.generateContent({ model: 'claude-sonnet-4-5', prompt: 'x' }),
        ).rejects.toMatchObject({ name: 'AppError', code });

        createMock.mockResolvedValueOnce(
          streamOf(
            { type: 'content_block_delta', delta: { type: 'text_delta', text: 'part' } },
            { type: 'message_delta', delta: { stop_reason: stopReason } },
            { type: 'message_stop' },
          ),
        );
        const parts: string[] = [];
        await expect(
          (async () => {
            for await (const chunk of provider.generateContentStream({
              model: 'claude-sonnet-4-5',
              prompt: 'x',
            })) {
              if (chunk.text) parts.push(chunk.text);
            }
          })(),
        ).rejects.toMatchObject({ name: 'AppError', code });
        expect(parts).toEqual(['part']);
      },
    );

    it('rejects a stream that ends without a stop_reason and does not commit broken chat turns', async () => {
      const provider = createAnthropicProvider();
      createMock.mockResolvedValueOnce(
        streamOf({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'half' } }),
      );
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'claude-sonnet-4-5',
            prompt: 'x',
          })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });

      createMock
        .mockResolvedValueOnce(
          streamOf(
            { type: 'content_block_delta', delta: { type: 'text_delta', text: 'half' } },
            { type: 'message_stop' },
          ),
        )
        .mockResolvedValueOnce(
          streamOf(
            { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } },
            { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
            { type: 'message_stop' },
          ),
        );
      const session = await provider.createChatSession({
        model: 'claude-sonnet-4-5',
        system: 'sys',
      });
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
      expect(createMock.mock.calls[2][0].messages).toEqual([{ role: 'user', content: 'next' }]);
    });

    it('rejects empty single and streamed answers', async () => {
      const provider = createAnthropicProvider();
      createMock.mockResolvedValueOnce({
        content: [{ type: 'text', text: ' \n' }],
        stop_reason: 'end_turn',
      });
      await expect(
        provider.generateContent({ model: 'claude-sonnet-4-5', prompt: 'x' }),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_EMPTY' });

      createMock.mockResolvedValueOnce(
        streamOf(
          { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
          { type: 'message_stop' },
        ),
      );
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'claude-sonnet-4-5',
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
            yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'part' } };
            await new Promise<void>(() => {});
          },
        });
        const provider = createAnthropicProvider();
        const iter = provider.generateContentStream({ model: 'claude-sonnet-4-5', prompt: 'x' });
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

    it('closes the inner reader and aborts the request when a chat consumer stops early', async () => {
      const streamController = new AbortController();
      let requestSignal: AbortSignal | undefined;
      createMock.mockImplementationOnce((_body: unknown, opts?: { signal?: AbortSignal }) => {
        requestSignal = opts?.signal;
        return Promise.resolve({
          controller: streamController,
          async *[Symbol.asyncIterator]() {
            yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'first' } };
            yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } };
          },
        });
      });
      const provider = createAnthropicProvider();
      const chat = await provider.createChatSession({ model: 'claude-sonnet-4-5' });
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

    it('maps inherited prototype property names as unrecognized stop reasons to PROVIDER_INTERRUPTED', async () => {
      createMock.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'partial' }],
        stop_reason: 'constructor',
      });
      const provider = createAnthropicProvider();
      await expect(
        provider.generateContent({ model: 'claude-sonnet-4-5', prompt: 'x' }),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });
    });
  });
});
