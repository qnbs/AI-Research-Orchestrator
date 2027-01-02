import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../../lib/errors';
import { createGeminiProvider } from './gemini';

const {
  generateContentMock,
  generateContentStreamMock,
  sendMessageStreamMock,
  chatCreateMock,
  getProviderApiKey,
} = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
  generateContentStreamMock: vi.fn(),
  sendMessageStreamMock: vi.fn(),
  chatCreateMock: vi.fn(),
  getProviderApiKey: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(function MockGoogleGenAI(this: {
    models: {
      generateContent: typeof generateContentMock;
      generateContentStream: typeof generateContentStreamMock;
    };
    chats: { create: typeof chatCreateMock };
  }) {
    this.models = {
      generateContent: generateContentMock,
      generateContentStream: generateContentStreamMock,
    };
    this.chats = {
      create: chatCreateMock,
    };
  }),
}));

vi.mock('../apiKeyService', () => ({
  getProviderApiKey: (...args: unknown[]) => getProviderApiKey(...args),
}));

describe('createGeminiProvider', () => {
  let provider: ReturnType<typeof createGeminiProvider>;

  beforeEach(() => {
    provider = createGeminiProvider();
    provider.reset?.();
    generateContentMock.mockReset();
    generateContentStreamMock.mockReset();
    sendMessageStreamMock.mockReset();
    chatCreateMock.mockReset();
    getProviderApiKey.mockReset();
    getProviderApiKey.mockResolvedValue('AIza-test-key');
    chatCreateMock.mockReturnValue({
      sendMessageStream: sendMessageStreamMock,
    });
  });

  it('generates content with JSON schema config', async () => {
    generateContentMock.mockResolvedValueOnce({
      text: '{"topic":"aspirin"}',
      candidates: [{ finishReason: 'STOP' }],
    });

    const response = await provider.generateContent({
      model: 'gemini-helium',
      prompt: 'rank these',
      json: true,
      jsonSchema: { type: 'object', properties: { topic: { type: 'string' } } },
      temperature: 0.2,
      maxOutputTokens: 128,
    });

    expect(response.text).toBe('{"topic":"aspirin"}');
    expect(generateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-helium',
        contents: 'rank these',
        config: expect.objectContaining({
          maxOutputTokens: 128,
          thinkingConfig: { thinkingLevel: 'LOW' },
          responseMimeType: 'application/json',
          responseSchema: expect.objectContaining({ type: 'OBJECT' }),
        }),
      }),
    );
  });

  it('sends a temperature only to models that use it', async () => {
    generateContentMock.mockResolvedValue({ text: 'ok', candidates: [{ finishReason: 'STOP' }] });
    await provider.generateContent({ model: 'gemini-helium', prompt: 'x', temperature: 0.2 });
    await provider.generateContent({
      model: 'gemini-3.5-flash-lite',
      prompt: 'x',
      temperature: 0.2,
    });
    await provider.generateContent({
      model: 'gemini-2.5-flash-lite',
      prompt: 'x',
      temperature: 0.2,
    });
    const [helium, lite, older] = generateContentMock.mock.calls.map(([request]) => request.config);
    expect(helium).not.toHaveProperty('temperature');
    expect(lite).toMatchObject({ thinkingConfig: { thinkingLevel: 'LOW' } });
    expect(lite).not.toHaveProperty('temperature');
    expect(older).toMatchObject({ temperature: 0.2 });
    expect(older).not.toHaveProperty('thinkingConfig');
  });

  it('tells a missing model from an invalid key', () => {
    expect(provider.mapError({ status: 404, message: 'not found' })).toMatchObject({
      code: 'PROVIDER_MODEL_UNAVAILABLE',
      retryable: false,
    });
    const invalidKey = Object.assign(new Error('API key not valid. Please pass a valid API key.'), {
      status: 400,
    });
    expect(provider.mapError(invalidKey).code).toBe('PROVIDER_AUTH');
  });

  it('streams content chunks', async () => {
    generateContentStreamMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { text: 'chunk-a' };
        yield { text: 'chunk-b', candidates: [{ finishReason: 'STOP' }] };
      },
    });

    const chunks: string[] = [];
    for await (const chunk of provider.generateContentStream({
      model: 'gemini-helium',
      prompt: 'synthesize',
    })) {
      if (chunk.text) chunks.push(chunk.text);
    }

    expect(chunks).toEqual(['chunk-a', 'chunk-b']);
  });

  it('creates a chat session with mapped history roles', async () => {
    sendMessageStreamMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { text: 'reply', candidates: [{ finishReason: 'STOP' }] };
      },
    });

    const session = await provider.createChatSession({
      model: 'gemini-helium',
      system: 'You are helpful',
      history: [
        { role: 'user', text: 'hi' },
        { role: 'model', text: 'hello' },
      ],
    });

    const chunks: string[] = [];
    for await (const chunk of await session.sendMessageStream({ message: 'next' })) {
      if (chunk.text) chunks.push(chunk.text);
    }

    expect(chunks).toEqual(['reply']);
    expect(chatCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-helium',
        history: [
          { role: 'user', parts: [{ text: 'hi' }] },
          { role: 'model', parts: [{ text: 'hello' }] },
        ],
      }),
    );
  });

  it('maps auth errors from provider responses', () => {
    const mapped = provider.mapError({ status: 401, message: 'invalid key' });
    expect(mapped).toBeInstanceOf(AppError);
    expect(mapped.code).toBe('PROVIDER_AUTH');
    expect(mapped.retryable).toBe(false);
  });

  it('throws NO_API_KEY when vault is empty', async () => {
    getProviderApiKey.mockResolvedValueOnce(null);

    await expect(
      provider.generateContent({ model: 'gemini-helium', prompt: 'ping' }),
    ).rejects.toMatchObject({ code: 'NO_API_KEY' });
  });

  it('testConnection pings the model', async () => {
    const timeoutSignal = new AbortController().signal;
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal);
    generateContentMock.mockResolvedValueOnce({ text: 'p' });
    expect(provider.testConnection).toBeDefined();
    await expect(provider.testConnection!()).resolves.toBe(true);
    expect(timeoutSpy).toHaveBeenCalledWith(15_000);
    expect(generateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-3.5-flash-lite',
        contents: 'ping',
        config: {
          store: false,
          maxOutputTokens: 1,
          abortSignal: timeoutSignal,
        },
      }),
    );
    timeoutSpy.mockRestore();
  });

  it('exposes webGrounding + nativeJsonSchema capabilities', () => {
    expect(provider.capabilities.webGrounding).toBe(true);
    expect(provider.capabilities.structuredOutput.nativeJsonSchema).toBe(true);
    expect(provider.capabilities.requiresApiKey).toBe(true);
  });

  it('passes abortSignal and system instruction into generateContent', async () => {
    generateContentMock.mockResolvedValueOnce({
      text: 'ok',
      candidates: [{ finishReason: 'STOP' }],
    });
    const controller = new AbortController();
    await provider.generateContent({
      model: 'gemini-helium',
      prompt: 'ping',
      system: 'Be brief',
      signal: controller.signal,
      webGrounding: true,
      effort: 'medium',
    });
    expect(generateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          systemInstruction: 'Be brief',
          abortSignal: controller.signal,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: 'MEDIUM' },
        }),
      }),
    );
  });

  it('extracts grounding sources from candidates', async () => {
    generateContentMock.mockResolvedValueOnce({
      text: 'summary',
      candidates: [
        {
          finishReason: 'STOP',
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: 'https://example.org/a', title: 'A' } },
              { web: { uri: 'https://example.org/b' } },
              { web: {} },
            ],
          },
        },
      ],
    });
    const response = await provider.generateContent({
      model: 'gemini-helium',
      prompt: 'grounded',
      webGrounding: true,
    });
    expect(response.sources).toEqual([
      { uri: 'https://example.org/a', title: 'A' },
      { uri: 'https://example.org/b', title: undefined },
    ]);
  });

  it('converts nested JSON schema types for Gemini', async () => {
    generateContentMock.mockResolvedValueOnce({
      text: '[]',
      candidates: [{ finishReason: 'STOP' }],
    });
    await provider.generateContent({
      model: 'gemini-helium',
      prompt: 'schema',
      json: true,
      jsonSchema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            tags: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    });
    const config = generateContentMock.mock.calls[0]?.[0]?.config as {
      responseSchema: Record<string, unknown>;
    };
    expect(config.responseSchema).toMatchObject({
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          score: { type: 'INTEGER' },
          tags: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    });
  });

  it('maps rate-limit, quota, safety, and abort errors', () => {
    expect(provider.mapError({ status: 429, message: 'slow down' }).code).toBe(
      'PROVIDER_RATE_LIMIT',
    );
    expect(provider.mapError({ status: 429 }).retryable).toBe(true);

    expect(provider.mapError(new Error('quota exhausted')).code).toBe('PROVIDER_QUOTA');
    expect(provider.mapError(new Error('quota exhausted')).retryable).toBe(false);

    expect(
      provider.mapError({
        response: { candidates: [{ finishReason: 'SAFETY' }] },
      }).code,
    ).toBe('PROVIDER_PARSE_FAILURE');
    expect(
      provider.mapError({
        response: { candidates: [{ finishReason: 'MAX_TOKENS' }] },
      }).message,
    ).toMatch(/token limit/i);

    // Provider adapters map AbortError → PROVIDER_UNAVAILABLE (non-retryable).
    // STREAM_ABORTED is stamped at the geminiService façade, not in mapError.
    const abortDom = new DOMException('Aborted', 'AbortError');
    expect(provider.mapError(abortDom)).toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      retryable: false,
    });

    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    expect(provider.mapError(abortErr)).toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      retryable: false,
    });

    const existing = new AppError({ code: 'PROVIDER_AUTH', message: 'keep', retryable: false });
    expect(provider.mapError(existing)).toBe(existing);
  });

  it('reset forces a new GoogleGenAI client on next call', async () => {
    const { GoogleGenAI } = await import('@google/genai');
    generateContentMock.mockResolvedValue({ text: 'ok', candidates: [{ finishReason: 'STOP' }] });
    await provider.generateContent({ model: 'gemini-helium', prompt: 'a' });
    const callsBefore = vi.mocked(GoogleGenAI).mock.calls.length;
    provider.reset?.();
    await provider.generateContent({ model: 'gemini-helium', prompt: 'b' });
    expect(vi.mocked(GoogleGenAI).mock.calls.length).toBeGreaterThan(callsBefore);
  });

  describe('incomplete, refused, silent and empty answers (#604)', () => {
    const streamOf = (...chunks: unknown[]) => ({
      async *[Symbol.asyncIterator]() {
        await Promise.resolve();
        for (const chunk of chunks) yield chunk;
      },
    });

    it.each<[string | undefined, string]>([
      ['MAX_TOKENS', 'PROVIDER_CUT_OFF'],
      ['CONTINUATION', 'PROVIDER_CUT_OFF'],
      ['SAFETY', 'PROVIDER_REFUSED'],
      ['RECITATION', 'PROVIDER_REFUSED'],
      ['PROHIBITED_CONTENT', 'PROVIDER_REFUSED'],
      ['BLOCKLIST', 'PROVIDER_REFUSED'],
      ['OTHER', 'PROVIDER_INTERRUPTED'],
      ['FINISH_REASON_UNSPECIFIED', 'PROVIDER_INTERRUPTED'],
      [undefined, 'PROVIDER_INTERRUPTED'],
    ])(
      'rejects single and streamed answers with finishReason %s as %s',
      async (finishReason, code) => {
        generateContentMock.mockResolvedValueOnce({
          text: 'partial',
          candidates: finishReason ? [{ finishReason }] : [{}],
        });
        await expect(
          provider.generateContent({ model: 'gemini-helium', prompt: 'x' }),
        ).rejects.toMatchObject({ name: 'AppError', code });

        generateContentStreamMock.mockResolvedValueOnce(
          streamOf(
            { text: 'part' },
            { text: '', candidates: finishReason ? [{ finishReason }] : [{}] },
          ),
        );
        const parts: string[] = [];
        await expect(
          (async () => {
            for await (const chunk of provider.generateContentStream({
              model: 'gemini-helium',
              prompt: 'x',
            })) {
              if (chunk.text) parts.push(chunk.text);
            }
          })(),
        ).rejects.toMatchObject({ name: 'AppError', code });
        expect(parts).toEqual(['part']);
      },
    );

    it('rejects promptFeedback.blockReason as PROVIDER_REFUSED', async () => {
      generateContentMock.mockResolvedValueOnce({
        text: '',
        promptFeedback: { blockReason: 'SAFETY' },
        candidates: [],
      });
      await expect(
        provider.generateContent({ model: 'gemini-helium', prompt: 'x' }),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_REFUSED' });
    });

    it('rejects a stream that ends without a terminal finishReason', async () => {
      generateContentStreamMock.mockResolvedValueOnce(streamOf({ text: 'half' }));
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'gemini-helium',
            prompt: 'x',
          })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });

      sendMessageStreamMock.mockResolvedValueOnce(
        streamOf({ text: 'half', candidates: [{ finishReason: 'FINISH_REASON_UNSPECIFIED' }] }),
      );
      const session = await provider.createChatSession({ model: 'gemini-helium' });
      await expect(
        (async () => {
          for await (const _chunk of await session.sendMessageStream({ message: 'x' })) {
            // drain
          }
        })(),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_INTERRUPTED' });
    });

    it('rejects empty single and streamed answers', async () => {
      generateContentMock.mockResolvedValueOnce({
        text: '  \n',
        candidates: [{ finishReason: 'STOP' }],
      });
      await expect(
        provider.generateContent({ model: 'gemini-helium', prompt: 'x' }),
      ).rejects.toMatchObject({ name: 'AppError', code: 'PROVIDER_EMPTY' });

      generateContentStreamMock.mockResolvedValueOnce(
        streamOf({ text: '', candidates: [{ finishReason: 'STOP' }] }),
      );
      await expect(
        (async () => {
          for await (const _chunk of provider.generateContentStream({
            model: 'gemini-helium',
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
        let passedSignal: AbortSignal | undefined;
        generateContentStreamMock.mockImplementationOnce(
          (args: { config?: { abortSignal?: AbortSignal } }) => {
            passedSignal = args.config?.abortSignal;
            return Promise.resolve({
              async *[Symbol.asyncIterator]() {
                yield { text: 'part' };
                await new Promise<void>(() => {});
              },
            });
          },
        );
        const iter = provider.generateContentStream({ model: 'gemini-helium', prompt: 'x' });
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
        expect(passedSignal?.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(await pending).toMatchObject({ name: 'AppError', code: 'PROVIDER_SILENT' });
        expect(passedSignal?.aborted).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
