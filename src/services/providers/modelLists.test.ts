import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnthropicProvider } from './anthropic';
import { createGeminiProvider } from './gemini';
import {
  ANTHROPIC_DEFAULT_MODEL,
  GEMINI_DEFAULT_MODEL,
  OPENAI_DEFAULT_MODEL,
} from './modelCatalog';
import { isTextModel } from './modelLists';
import { createOpenAIProvider } from './openai';

const { fetchMock, getProviderApiKey } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  getProviderApiKey: vi.fn(),
}));

vi.mock('../apiKeyService', () => ({ getProviderApiKey }));

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'x-should-retry': 'false' },
  });

const PROVIDERS = [
  { name: 'gemini', create: createGeminiProvider },
  { name: 'openai', create: createOpenAIProvider },
  { name: 'anthropic', create: createAnthropicProvider },
];

describe('listModels', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    getProviderApiKey.mockReset().mockResolvedValue('test-key');
    PROVIDERS.forEach(({ create }) => create().reset?.());
  });

  it('keeps the Gemini models that generate text', async () => {
    fetchMock.mockResolvedValueOnce(
      answer({
        models: [
          { name: 'models/gemini-9-new', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-9-image', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-embedding-9', supportedGenerationMethods: ['embedContent'] },
          {
            name: `models/${GEMINI_DEFAULT_MODEL}`,
            supportedGenerationMethods: ['generateContent'],
          },
        ],
      }),
    );
    await expect(createGeminiProvider().listModels?.({})).resolves.toEqual([
      GEMINI_DEFAULT_MODEL,
      'gemini-9-new',
    ]);
  });

  it('lists new OpenAI text models first after the recommended ones', async () => {
    fetchMock.mockResolvedValueOnce(
      answer({
        object: 'list',
        data: [
          { id: 'gpt-9-old', created: 1 },
          { id: 'gpt-9-new', created: 2 },
          { id: 'gpt-9-pro', created: 3 },
          { id: 'gpt-image-9', created: 3 },
          { id: 'text-embedding-9', created: 3 },
          { id: OPENAI_DEFAULT_MODEL, created: 0 },
        ],
      }),
    );
    await expect(createOpenAIProvider().listModels?.({})).resolves.toEqual([
      OPENAI_DEFAULT_MODEL,
      'gpt-9-new',
      'gpt-9-old',
    ]);
  });

  it('shows the list of an OpenAI-compatible endpoint as it is', async () => {
    fetchMock.mockResolvedValueOnce(
      answer({ object: 'list', data: [{ id: 'vendor/model-a' }, { id: 'vendor/model-b' }] }),
    );
    const models = createOpenAIProvider().listModels?.({ baseURL: 'https://openrouter.ai/api/v1' });
    await expect(models).resolves.toEqual(['vendor/model-a', 'vendor/model-b']);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://openrouter.ai/api/v1/models');
  });

  it('reads all pages of the Anthropic list', async () => {
    fetchMock
      .mockResolvedValueOnce(
        answer({ data: [{ id: 'claude-new-9' }], has_more: true, last_id: 'claude-new-9' }),
      )
      .mockResolvedValueOnce(
        answer({ data: [{ id: ANTHROPIC_DEFAULT_MODEL }], has_more: false, last_id: null }),
      );
    await expect(createAnthropicProvider().listModels?.({})).resolves.toEqual([
      ANTHROPIC_DEFAULT_MODEL,
      'claude-new-9',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(PROVIDERS)('sends nothing without a key ($name)', async ({ create }) => {
    getProviderApiKey.mockResolvedValue(null);
    await expect(create().listModels?.({})).rejects.toMatchObject({ code: 'NO_API_KEY' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(PROVIDERS)('reports a refused request ($name)', async ({ create }) => {
    fetchMock.mockResolvedValue(answer({ error: { message: 'denied' } }, 401));
    await expect(create().listModels?.({})).rejects.toThrow();
  });

  it.each(PROVIDERS)('can be aborted ($name)', async ({ create }) => {
    const signal = AbortSignal.abort();
    fetchMock.mockImplementation((_url, init?: RequestInit) =>
      init?.signal?.aborted
        ? Promise.reject(new DOMException('Aborted', 'AbortError'))
        : Promise.resolve(answer({ data: [], models: [] })),
    );
    await expect(create().listModels?.({ signal })).rejects.toThrow();
  });
});

describe('isTextModel', () => {
  it('leaves out models that were shut down', () => {
    expect(isTextModel('openai', 'gpt-4o-2024-05-13')).toBe(false);
  });
});
