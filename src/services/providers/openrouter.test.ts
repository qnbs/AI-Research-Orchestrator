import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenRouterProvider } from './openrouter';
import { reloadOpenRouterCatalogForTests } from './openrouterCatalog';
import {
  OPENROUTER_PAUSE_MS,
  openRouterPausedUntil,
  reloadOpenRouterPauseForTests,
  resumeOpenRouter,
} from './openrouterPause';

const { getProviderApiKey } = vi.hoisted(() => ({ getProviderApiKey: vi.fn() }));
vi.mock('../apiKeyService', () => ({ getProviderApiKey }));

const FREE = 'z-ai/glm-5.3:free';
const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const failure = (
  status: number,
  message: string,
  metadata: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) => json({ error: { code: status, message, metadata } }, status, headers);
const answer = (content: string) =>
  json({
    model: FREE,
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5, cost: 0 },
  });
const events = (...chunks: unknown[]) =>
  new Response(
    [...chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`), 'data: [DONE]\n\n'].join(''),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );
const delta = (content: string) => ({ choices: [{ index: 0, delta: { content } }] });
const END = { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] };

const sentBody = (call = 0) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body));
const provider = createOpenRouterProvider();
const ask = (options = {}) => provider.generateContent({ model: FREE, prompt: 'x', ...options });
const codeOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeDefined();
  return provider.mapError(error);
};
const collect = async (stream: AsyncIterable<{ text?: string }>) => {
  const parts: string[] = [];
  for await (const { text } of stream) if (text) parts.push(text);
  return parts;
};

beforeEach(() => {
  resumeOpenRouter();
  provider.reset?.();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  getProviderApiKey.mockReset();
  getProviderApiKey.mockResolvedValue('sk-or-v1-test');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('OpenRouter requests', () => {
  it('uses its own key and the fixed address, whatever base URL is stored', async () => {
    fetchMock.mockResolvedValueOnce(answer('hello'));
    const response = await ask({ baseURL: 'https://proxy.example/v1' });

    expect(response).toMatchObject({ text: 'hello', usage: { totalTokens: 5 } });
    expect(getProviderApiKey).toHaveBeenCalledWith('openrouter');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://openrouter.ai/api/v1/chat/completions');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer sk-or-v1-test');
    // They would create a public entry for the app.
    expect(headers.has('HTTP-Referer')).toBe(false);
  });

  it('refuses data collection and any price for a free model, and names no other model', async () => {
    fetchMock.mockResolvedValueOnce(answer('{}'));
    await ask({ json: true });
    expect(sentBody()).toMatchObject({
      model: FREE,
      response_format: { type: 'json_object' },
      provider: {
        data_collection: 'deny',
        max_price: { prompt: 0, completion: 0 },
        require_parameters: true,
      },
    });
    expect(sentBody()).not.toHaveProperty('models');
  });

  it('sets no price limit of zero for a paid model and drops a temperature it rejects', async () => {
    fetchMock.mockResolvedValueOnce(answer('ok'));
    await ask({ model: 'openai/gpt-6.2-sol', temperature: 0.2 });
    expect(sentBody().provider).toEqual({ data_collection: 'deny' });
    expect(sentBody()).not.toHaveProperty('temperature');
  });

  it('passes the highest price of the run on, in USD per million tokens', async () => {
    fetchMock.mockResolvedValueOnce(answer('ok'));
    await ask({ model: 'a/paid', maxPrice: { input: 0.15, output: 0.6 } });
    expect(sentBody().provider.max_price).toEqual({ prompt: 0.15, completion: 0.6 });
  });

  it('allows no price when the list called the model free or the limit is zero', async () => {
    fetchMock.mockImplementation(async () => answer('ok'));
    const model = { id: 'a/promo', parameters: [], price: { input: 0, output: 0 } };
    // An old list counts here: the user chose the model because it cost nothing.
    localStorage.setItem('aro-openrouter-models', JSON.stringify({ loadedAt: 1, models: [model] }));
    reloadOpenRouterCatalogForTests();
    await ask({ model: 'a/promo' });
    await ask({ model: 'a/promo:nitro' });
    const strict = provider.forSettings?.({
      openRouter: { dataCollection: 'deny', zdr: false, maxRunUsd: 0 },
    });
    await strict?.generateContent({ model: 'a/paid', prompt: 'x' });
    localStorage.clear();
    reloadOpenRouterCatalogForTests();

    for (const call of [0, 1, 2]) {
      expect(sentBody(call).provider.max_price).toEqual({ prompt: 0, completion: 0 });
    }
  });

  it('refuses to pay for a model that was chosen while it cost nothing', async () => {
    fetchMock.mockImplementation(async () => answer('ok'));
    const openRouter = {
      dataCollection: 'deny',
      zdr: false,
      maxRunUsd: null,
      freeModel: 'a/promo',
    } as const;
    const chosen = provider.forSettings?.({ openRouter });
    // The list has a price for it by now, or does not name it any more.
    await chosen?.generateContent({ model: 'a/promo', prompt: 'x' });
    await chosen?.generateContent({ model: 'a/paid', prompt: 'x' });
    expect(sentBody().provider.max_price).toEqual({ prompt: 0, completion: 0 });
    expect(sentBody(1).provider).not.toHaveProperty('max_price');
  });

  it('sends the rules of the user, but only after they were loosened', async () => {
    fetchMock.mockImplementation(async () => answer('ok'));
    const openRouter = { dataCollection: 'allow', zdr: true, maxRunUsd: null } as const;
    const loosened = provider.forSettings?.({ openRouter });
    await loosened?.generateContent({ model: 'openai/gpt-6.2-sol', prompt: 'x' });
    expect(sentBody().provider).toEqual({ data_collection: 'allow', zdr: true });
    await provider.forSettings?.({}).generateContent({ model: 'openai/gpt-6.2-sol', prompt: 'x' });
    expect(sentBody(1).provider).toEqual({ data_collection: 'deny' });
  });

  it('reports the model that answered and the cost', async () => {
    const onAnswer = vi.fn();
    fetchMock.mockResolvedValueOnce(answer('ok'));
    await ask({ model: 'openrouter/free', onAnswer });
    expect(onAnswer).toHaveBeenCalledWith({ model: FREE, costUsd: 0 });
  });

  it('sends nothing without a key', async () => {
    getProviderApiKey.mockResolvedValue(null);
    expect((await codeOf(ask())).code).toBe('NO_API_KEY');
    expect((await codeOf(provider.createChatSession({ model: FREE }))).code).toBe('NO_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tests the connection without using up a free request', async () => {
    fetchMock.mockResolvedValueOnce(json({ data: { label: 'x' } }));
    await expect(provider.testConnection?.()).resolves.toBe(true);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://openrouter.ai/api/v1/key');
  });
});

describe('OpenRouter streaming and chat', () => {
  it.each([
    ['z-ai/glm-5.3:free', undefined, 'low'],
    // This model has no medium level.
    ['z-ai/glm-5.3:free', 'medium', 'low'],
    ['z-ai/glm-5.3:free', 'high', 'high'],
    ['particle-ai/particle-1:free', 'medium', 'medium'],
    ['example/unknown', 'medium', undefined],
  ])('lets %s with effort %s think at %s', async (model, effort, expected) => {
    fetchMock.mockResolvedValueOnce(answer('ok'));
    await ask({ model, effort });
    expect(sentBody().reasoning).toEqual(expected && { effort: expected });
  });

  it('streams text', async () => {
    fetchMock.mockResolvedValueOnce(events(delta('a'), delta('b'), END));
    const stream = provider.generateContentStream({ model: FREE, prompt: 'x' });
    expect(await collect(stream)).toEqual(['a', 'b']);
  });

  it('reports the model with the first part and the cost with the last', async () => {
    const onAnswer = vi.fn();
    const last = { model: FREE, choices: [], usage: { cost: 0.01 } };
    fetchMock.mockResolvedValueOnce(events({ model: FREE, ...delta('a') }, delta('b'), END, last));
    await collect(provider.generateContentStream({ model: FREE, prompt: 'x', onAnswer }));
    expect(onAnswer.mock.calls).toEqual([[{ model: FREE }], [{ model: FREE, costUsd: 0.01 }]]);
  });

  it('keeps the text before an error in the middle of the stream and reports the error', async () => {
    fetchMock.mockResolvedValueOnce(
      events(delta('a'), {
        error: { code: 502, message: 'Provider disconnected' },
        choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }],
      }),
    );
    const parts: string[] = [];
    const run = async () => {
      for await (const { text } of provider.generateContentStream({ model: FREE, prompt: 'x' })) {
        if (text) parts.push(text);
      }
    };
    expect(await codeOf(run())).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', status: 502 });
    expect(parts).toEqual(['a']);
  });

  it('remembers complete turns only', async () => {
    fetchMock
      .mockResolvedValueOnce(events(delta('first'), END))
      .mockResolvedValueOnce(events(delta('br'), { error: { code: 502, message: 'gone' } }))
      .mockResolvedValueOnce(events(delta('third'), END));
    const session = await provider.createChatSession({ model: FREE, system: 'context' });
    await collect(await session.sendMessageStream({ message: 'one' }));
    await codeOf(session.sendMessageStream({ message: 'two' }).then(collect));
    await collect(await session.sendMessageStream({ message: 'three' }));
    expect(sentBody(2).messages.map(({ content }: { content: string }) => content)).toEqual([
      'context',
      'one',
      'first',
      'three',
    ]);
  });

  it('passes a cancellation on and does not retry it', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const controller = new AbortController();
    const pending = codeOf(ask({ signal: controller.signal }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    controller.abort();
    expect((await pending).retryable).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe('OpenRouter errors', () => {
  it.each([
    [401, 'No auth credentials found', {}, 'PROVIDER_AUTH'],
    [402, 'Insufficient credits', {}, 'PROVIDER_QUOTA'],
    [403, 'Budget spent', { limit_source: 'openrouter_key_limit' }, 'PROVIDER_QUOTA'],
    [403, 'Flagged', { error_type: 'content_policy_violation' }, 'PROVIDER_REFUSED'],
    [404, 'No endpoints found for a/b:free.', {}, 'PROVIDER_MODEL_UNAVAILABLE'],
    [404, 'No endpoints found matching your data policy', {}, 'PROVIDER_NO_MATCH'],
    [400, 'a/b is not a valid model ID', {}, 'PROVIDER_MODEL_UNAVAILABLE'],
    [429, 'Rate limit exceeded', {}, 'PROVIDER_RATE_LIMIT'],
    [502, 'Provider returned error', {}, 'PROVIDER_UNAVAILABLE'],
    [503, 'Overloaded', { error_type: 'provider_overloaded' }, 'PROVIDER_UNAVAILABLE'],
    [
      503,
      'There is no available model provider that meets your routing requirements',
      {},
      'PROVIDER_NO_MATCH',
    ],
  ])('tells %i "%s" apart', async (status, message, metadata, code) => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => failure(status, message, metadata));
    const pending = codeOf(ask());
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pending).toMatchObject({ code, status });
    // Only a disturbance that may pass by itself is tried again.
    expect(fetchMock).toHaveBeenCalledTimes(code === 'PROVIDER_UNAVAILABLE' ? 3 : 1);
  });

  it('does not wait when no provider fits, even if a time is named', async () => {
    const message = 'No available model provider that meets your routing requirements';
    fetchMock.mockImplementation(async () => failure(503, message, {}, { 'Retry-After': '1' }));
    expect((await codeOf(ask())).code).toBe('PROVIDER_NO_MATCH');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('tries a disturbed provider again after a short wait', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(failure(502, 'down')).mockResolvedValue(answer('ok'));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(900);
    expect(fetchMock).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(400);
    expect((await pending).text).toBe('ok');
  });

  it.each([400, 413, 422])('does not call a rejected request (%i) retryable', async (status) => {
    fetchMock.mockImplementation(async () => failure(status, 'Too large'));
    expect((await codeOf(ask())).retryable).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each<[{ finish_reason: string; refusal?: string }, string]>([
    [{ finish_reason: 'content_filter' }, 'PROVIDER_REFUSED'],
    [{ finish_reason: 'stop', refusal: 'I cannot help with that.' }, 'PROVIDER_REFUSED'],
    [{ finish_reason: 'length' }, 'PROVIDER_CUT_OFF'],
  ])('does not take %o for a finished answer', async ({ finish_reason, refusal }, code) => {
    const text = { content: '', refusal };
    fetchMock.mockResolvedValueOnce(
      json({ choices: [{ index: 0, message: text, finish_reason }] }),
    );
    expect((await codeOf(ask())).code).toBe(code);

    fetchMock.mockResolvedValueOnce(
      events(delta('part'), { choices: [{ index: 0, delta: text, finish_reason }] }),
    );
    const session = await provider.createChatSession({ model: FREE });
    const parts: string[] = [];
    const chat = async () => {
      for await (const part of await session.sendMessageStream({ message: 'x' }))
        parts.push(part.text ?? '');
    };
    // The chat shows the error itself, so it must arrive translated.
    await expect(chat()).rejects.toMatchObject({ name: 'AppError', code });
    expect(parts).toEqual(['part']);
  });

  it('still reports the cost of an answer that was cut off', async () => {
    fetchMock.mockResolvedValueOnce(
      events(
        { choices: [{ index: 0, delta: { content: 'part' }, finish_reason: 'length' }] },
        { model: FREE, choices: [], usage: { cost: 0.02 } },
      ),
    );
    const onAnswer = vi.fn();
    const run = collect(provider.generateContentStream({ model: FREE, prompt: 'x', onAnswer }));
    expect((await codeOf(run)).code).toBe('PROVIDER_CUT_OFF');
    expect(onAnswer).toHaveBeenLastCalledWith({ model: FREE, costUsd: 0.02 });
  });

  it('leaves the text for a missing key to the translations', async () => {
    getProviderApiKey.mockResolvedValue(null);
    expect((await codeOf(ask())).message).toBe('');
  });

  it('repeats an overload that arrives inside a successful response', async () => {
    vi.useFakeTimers();
    const error = {
      code: 503,
      message: 'Provider overloaded; cannot support this request',
      metadata: { error_type: 'provider_overloaded' },
    };
    fetchMock.mockResolvedValueOnce(json({ error })).mockResolvedValue(answer('ok'));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await pending).text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('finds an error inside a successful response', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 402, message: 'No credits' } }));
    expect((await codeOf(ask())).code).toBe('PROVIDER_QUOTA');
  });

  it('calls a limit that resets much later a daily limit and does not wait for it', async () => {
    const reset = String(Date.now() + 3 * 3_600_000);
    fetchMock.mockResolvedValueOnce(
      failure(429, 'Rate limit exceeded: free-models-per-day', {}, { 'X-RateLimit-Reset': reset }),
    );
    expect((await codeOf(ask())).code).toBe('PROVIDER_DAILY_LIMIT');
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe('OpenRouter limits', () => {
  const limited = (headers?: Record<string, string>) =>
    failure(429, 'Rate limit exceeded', {}, headers);

  it('waits as long as Retry-After says', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(limited({ 'Retry-After': '7' }))
      .mockResolvedValue(answer('ok'));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(6_900);
    expect(fetchMock).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).text).toBe('ok');
  });

  it('pauses for five minutes after repeated limits, also after a restart', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => limited());
    for (let i = 0; i < 4; i += 1) expect((await codeOf(ask())).code).toBe('PROVIDER_RATE_LIMIT');
    expect((await codeOf(ask())).code).toBe('PROVIDER_PAUSED');
    expect(fetchMock).toHaveBeenCalledTimes(4);

    reloadOpenRouterPauseForTests();
    expect(openRouterPausedUntil()).toBe(Date.now() + OPENROUTER_PAUSE_MS);
    expect((await codeOf(ask())).code).toBe('PROVIDER_PAUSED');

    vi.setSystemTime(Date.now() + OPENROUTER_PAUSE_MS);
    fetchMock.mockImplementation(async () => answer('back'));
    expect((await ask()).text).toBe('back');
    reloadOpenRouterPauseForTests();
    expect(openRouterPausedUntil()).toBeNull();
  });

  it('can be resumed by hand', async () => {
    fetchMock.mockImplementation(async () => limited());
    for (let i = 0; i < 4; i += 1) await codeOf(ask());
    expect(openRouterPausedUntil()).not.toBeNull();
    resumeOpenRouter();
    fetchMock.mockImplementation(async () => answer('ok'));
    expect((await ask()).text).toBe('ok');
  });

  it('does not count other errors', async () => {
    fetchMock.mockImplementation(async () => failure(500, 'down'));
    for (let i = 0; i < 6; i += 1) await codeOf(ask());
    expect(openRouterPausedUntil()).toBeNull();
  });
});

describe('OpenRouter answers that are not finished', () => {
  const read = async (...chunks: unknown[]) => {
    fetchMock.mockResolvedValueOnce(events(...chunks));
    const parts: string[] = [];
    const run = async () => {
      for await (const { text } of provider.generateContentStream({ model: FREE, prompt: 'x' }))
        if (text) parts.push(text);
    };
    return { error: await codeOf(run()), parts };
  };

  it('does not take a stream without an ending for a finished answer', async () => {
    const { error, parts } = await read(delta('half'));
    expect(error.code).toBe('PROVIDER_INTERRUPTED');
    expect(parts).toEqual(['half']);
  });

  it('does not need an error object to notice an error', async () => {
    const choice = { index: 0, finish_reason: 'error' };
    const { error } = await read(delta('half'), { choices: [{ ...choice, delta: {} }] });
    expect(error.code).toBe('PROVIDER_INTERRUPTED');

    fetchMock.mockResolvedValueOnce(json({ choices: [{ ...choice, message: { content: 'h' } }] }));
    expect((await codeOf(ask())).code).toBe('PROVIDER_INTERRUPTED');
  });

  it('reports an empty answer', async () => {
    fetchMock.mockResolvedValueOnce(answer(' \n'));
    expect((await codeOf(ask())).code).toBe('PROVIDER_EMPTY');
    expect((await read(END)).error.code).toBe('PROVIDER_EMPTY');
  });

  /** Sends one part and then keeps the connection open. */
  const openConnection = (...chunks: unknown[]) => {
    fetchMock.mockImplementationOnce(async (_url, init) => {
      const body = new ReadableStream({
        start(controller) {
          for (const chunk of chunks)
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(chunk)}\n\n`));
          init?.signal?.addEventListener('abort', () =>
            controller.error(new DOMException('Aborted', 'AbortError')),
          );
        },
      });
      return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
    });
    return () => fetchMock.mock.calls.at(-1)?.[1]?.signal as AbortSignal;
  };

  it('stops waiting when nothing arrives any more, and closes the connection', async () => {
    vi.useFakeTimers();
    const signal = openConnection(delta('half'));
    const answers = provider.generateContentStream({ model: FREE, prompt: 'x' });
    expect(await answers[Symbol.asyncIterator]().next()).toMatchObject({ value: { text: 'half' } });
    const pending = codeOf(collect(answers));
    await vi.advanceTimersByTimeAsync(89_000);
    expect(signal().aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await pending).code).toBe('PROVIDER_SILENT');
    expect(signal().aborted).toBe(true);
  });

  it('gives a slow model more time for its first part', async () => {
    vi.useFakeTimers();
    openConnection();
    const pending = codeOf(collect(provider.generateContentStream({ model: FREE, prompt: 'x' })));
    let isDone = false;
    void pending.then(() => (isDone = true));
    await vi.advanceTimersByTimeAsync(200_000);
    expect(isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(101_000);
    expect((await pending).code).toBe('PROVIDER_SILENT');
  });

  it('keeps a cancellation a cancellation', async () => {
    const controller = new AbortController();
    openConnection(delta('half'));
    const answers = provider.generateContentStream({
      model: FREE,
      prompt: 'x',
      signal: controller.signal,
    });
    await answers[Symbol.asyncIterator]().next();
    const pending = collect(answers);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
