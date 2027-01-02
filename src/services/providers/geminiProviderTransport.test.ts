import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGeminiProvider } from './gemini';
import type { AIStreamChunk } from './types';

const FAKE_KEY = 'AIza-provider-transport-test';

vi.mock('../apiKeyService', () => ({
  getProviderApiKey: vi.fn(async () => FAKE_KEY),
}));

const MODEL = 'gemini-3-pro-preview';
const BASE = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}`;

const answer = (text: string, extra: object = {}) => ({
  candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', ...extra }],
});

const jsonResponse = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const sseResponse = (...texts: string[]) =>
  new Response(
    texts
      .map(
        (text, index) =>
          `data: ${JSON.stringify(
            answer(
              text,
              index === texts.length - 1 ? { finishReason: 'STOP' } : { finishReason: undefined },
            ),
          )}\n\n`,
      )
      .join(''),
    {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    },
  );

async function collect(stream: AsyncIterable<AIStreamChunk>): Promise<string> {
  let text = '';
  for await (const chunk of stream) text += chunk.text ?? '';
  return text;
}

/** Our provider with the installed `@google/genai`; only `fetch` is replaced. */
describe('Gemini provider through the installed SDK', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const provider = createGeminiProvider();

  const sent = (call = 0) => {
    const [input, init] = fetchMock.mock.calls[call] ?? [];
    return {
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    };
  };

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    provider.reset?.();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends schema, system text, limits and thinking level to v1beta', async () => {
    fetchMock.mockResolvedValue(jsonResponse(answer('{"ok":true}')));
    const result = await provider.generateContent({
      model: MODEL,
      prompt: 'rank these',
      system: 'be exact',
      temperature: 0.2,
      maxOutputTokens: 256,
      json: true,
      jsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } } },
      effort: 'high',
    });

    expect(result.text).toBe('{"ok":true}');
    const { url, headers, body } = sent();
    expect(url).toBe(`${BASE}:generateContent`);
    expect(headers.get('x-goog-api-key')).toBe(FAKE_KEY);
    expect(body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'rank these' }] }],
      systemInstruction: { parts: [{ text: 'be exact' }] },
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 256,
        responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } } },
        thinkingConfig: { thinkingLevel: 'HIGH' },
      },
    });
  });

  it('asks for web grounding and returns the sources', async () => {
    const web = { uri: 'https://example.org/a', title: 'Source A' };
    fetchMock.mockResolvedValue(
      jsonResponse(answer('grounded', { groundingMetadata: { groundingChunks: [{ web }] } })),
    );
    const result = await provider.generateContent({
      model: MODEL,
      prompt: 'find',
      webGrounding: true,
    });

    expect(sent().body.tools).toEqual([{ googleSearch: {} }]);
    expect(result.sources).toEqual([web]);
  });

  it('joins the chunks of a streamed answer', async () => {
    fetchMock.mockResolvedValue(sseResponse('first ', 'second'));
    const text = await collect(provider.generateContentStream({ model: MODEL, prompt: 'write' }));

    expect(text).toBe('first second');
    expect(sent().url).toBe(`${BASE}:streamGenerateContent?alt=sse`);
  });

  it('sends the earlier turns with a chat message', async () => {
    fetchMock.mockResolvedValue(sseResponse('reply'));
    const chat = await provider.createChatSession({
      model: MODEL,
      system: 'context',
      history: [
        { role: 'user', text: 'earlier question' },
        { role: 'model', text: 'earlier answer' },
      ],
    });
    const text = await collect(await chat.sendMessageStream({ message: 'next question' }));

    expect(text).toBe('reply');
    expect(sent().body.contents).toEqual([
      { role: 'user', parts: [{ text: 'earlier question' }] },
      { role: 'model', parts: [{ text: 'earlier answer' }] },
      { role: 'user', parts: [{ text: 'next question' }] },
    ]);
  });

  it('asks Google with every request not to store it', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('stream') ? sseResponse('a') : jsonResponse(answer('a')),
    );
    await provider.generateContent({ model: MODEL, prompt: 'x' });
    await collect(provider.generateContentStream({ model: MODEL, prompt: 'x' }));
    const chat = await provider.createChatSession({ model: MODEL });
    await collect(await chat.sendMessageStream({ message: 'x' }));
    await provider.testConnection!();

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies.map((body) => body.store)).toEqual([false, false, false, false]);
  });

  it('sends the system text and the thinking level with every chat message', async () => {
    fetchMock.mockImplementation(async () => sseResponse('reply'));
    const chat = await provider.createChatSession({ model: MODEL, system: 'context' });
    for (const message of ['first', 'second']) {
      await collect(await chat.sendMessageStream({ message }));
    }

    for (const [, init] of fetchMock.mock.calls) {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        systemInstruction: { parts: [{ text: 'context' }] },
        generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' } },
      });
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    [403, 'PROVIDER_AUTH', false],
    [429, 'PROVIDER_RATE_LIMIT', true],
  ])('maps HTTP %i to %s', async (status, code, retryable) => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ error: { code: status, message: 'refused' } }, status),
    );
    const error: unknown = await provider
      .generateContent({ model: MODEL, prompt: 'x' })
      .catch((reason: unknown) => reason);

    expect(provider.mapError(error)).toMatchObject({ code, retryable });
  });

  it('does not retry a request the user cancelled', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          // In browsers the DOMException of a cancelled fetch is an Error; in jsdom it is not,
          // and the SDK treats the two differently.
          const abort = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          if (init?.signal?.aborted) abort();
          else init?.signal?.addEventListener('abort', abort);
        }),
    );
    const pending = provider
      .generateContent({ model: MODEL, prompt: 'x', signal: controller.signal })
      .catch((reason: unknown) => reason);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    controller.abort();

    expect(provider.mapError(await pending)).toMatchObject({ retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('excludes a cut-off Gemini chat turn from subsequent turns (#604)', async () => {
    const cutOffSse = new Response(
      `data: ${JSON.stringify(answer('cut off reply', { finishReason: 'MAX_TOKENS' }))}\n\n`,
      { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
    );
    fetchMock
      .mockResolvedValueOnce(sseResponse('first ok'))
      .mockResolvedValueOnce(cutOffSse)
      .mockResolvedValueOnce(sseResponse('third ok'));

    const chat = await provider.createChatSession({ model: MODEL, system: 'context' });
    expect(await collect(await chat.sendMessageStream({ message: 'turn 1' }))).toBe('first ok');
    await expect(
      collect(await chat.sendMessageStream({ message: 'turn 2' })),
    ).rejects.toMatchObject({ code: 'PROVIDER_CUT_OFF' });
    expect(await collect(await chat.sendMessageStream({ message: 'turn 3' }))).toBe('third ok');

    expect(sent(2).body.contents).toEqual([
      { role: 'user', parts: [{ text: 'turn 1' }] },
      { role: 'model', parts: [{ text: 'first ok' }] },
      { role: 'user', parts: [{ text: 'turn 3' }] },
    ]);
  });
});
