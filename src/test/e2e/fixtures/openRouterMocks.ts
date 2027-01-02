/** Simulated OpenRouter for browser tests: model list, key, sign-in, JSON and streamed answers. */
import type { Page, Route } from '@playwright/test';
import { QUERY_GEN_JSON, RANKING_JSON } from './networkMocks';
import { PIPELINE_PUBMED_ARTICLE } from './pubmedArticle';

export const FREE_MODEL = 'z-ai/glm-5.3:free';
/** The response names another model than the request, as a router does. */
export const ANSWERING_MODEL = 'z-ai/glm-5.3-20261201:free';
export const OPENROUTER_KEY = 'sk-or-v1-e2e0000000000000000000000000000000000';

const model = (id: string, name: string, price = '0', parameters = ['response_format']) => ({
  id,
  name,
  context_length: 131_072,
  architecture: { output_modalities: ['text'] },
  pricing: { prompt: price, completion: price },
  supported_parameters: parameters,
});
const MODELS = [
  model(FREE_MODEL, 'Z.ai: GLM 5.3 (free)'),
  model('google/gemma-4-31b-it:free', 'Google: Gemma 4 31B (free)'),
  model('nvidia/nemotron-3-ultra-550b-a55b:free', 'NVIDIA: Nemotron 3 Ultra (free)', '0', []),
  model('example/paid-model', 'Example: Paid Model', '0.000002'),
];

const json = (route: Route, body: unknown, status = 200, headers = {}) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*', ...headers },
    body: JSON.stringify(body),
  });

const stream = (route: Route, text: string) => {
  const chunk = (body: object) =>
    `data: ${JSON.stringify({ model: ANSWERING_MODEL, ...body })}\n\n`;
  return route.fulfill({
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' },
    body: [
      chunk({ choices: [{ index: 0, delta: { content: text } }] }),
      chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }),
      chunk({ choices: [], usage: { cost: 0 } }),
      'data: [DONE]\n\n',
    ].join(''),
  });
};

export interface SentRequest {
  model: string;
  stream?: boolean;
  provider: Record<string, unknown>;
}

export interface OpenRouterMockResult {
  sent: SentRequest[];
  get authKeyExchanges(): number;
}

const escapeHtmlAttr = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

function fulfillAuthCallback(route: Route, page: Page, url: URL, tamperState: boolean) {
  const currentUrl = page.url();
  const expectedOrigin = currentUrl.startsWith('http') ? new URL(currentUrl).origin : null;
  const rawCallback = url.searchParams.get('callback_url') ?? '';
  let back: URL;
  try {
    back = new URL(rawCallback);
  } catch {
    return route.fulfill({ status: 400, contentType: 'text/plain', body: 'Invalid callback_url' });
  }
  if (!expectedOrigin || back.origin !== expectedOrigin) {
    return route.fulfill({
      status: 400,
      contentType: 'text/plain',
      body: 'Unexpected callback origin',
    });
  }
  // The user agrees at OpenRouter and comes back with a one-time code.
  back.searchParams.set('code', 'one-time-code');
  const incomingState = url.searchParams.get('state') ?? '';
  back.searchParams.set('state', tamperState ? `${incomingState}-tampered` : incomingState);
  const safeTarget = escapeHtmlAttr(back.toString());
  // Use a 200 HTML meta-refresh instead of HTTP 302 so WebKit accepts route.fulfill on navigations.
  return route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html><head><meta http-equiv="refresh" content="0;url=${safeTarget}"></head><body>Redirecting…</body></html>`,
  });
}

const DAILY_LIMIT = {
  error: { code: 429, message: 'Rate limit exceeded: free-models-per-day' },
};
/** Fixed far-future reset timestamp so daily-limit classification never depends on the runner clock. */
const DAILY_LIMIT_RESET_MS = String(Date.UTC(2099, 0, 1));

/** Answers every request to openrouter.ai and returns what the app sent to the models. */
export async function mockOpenRouter(
  page: Page,
  {
    limitAt,
    tamperState = false,
  }: { limitAt?: 'ranking' | 'synthesis'; tamperState?: boolean } = {},
): Promise<OpenRouterMockResult> {
  const sent: SentRequest[] = [];
  let authKeyExchangeCount = 0;
  const answerModel = (route: Route) => {
    const post = route.request().postData() ?? '{}';
    const body = JSON.parse(post) as SentRequest;
    sent.push(body);
    const isQuery = !body.stream && /PubMed search query/i.test(post);
    const step = body.stream ? 'synthesis' : isQuery ? 'query' : 'ranking';
    if (step === limitAt) {
      return json(route, DAILY_LIMIT, 429, {
        'X-RateLimit-Reset': DAILY_LIMIT_RESET_MS,
        'Access-Control-Expose-Headers': 'X-RateLimit-Reset',
      });
    }
    if (body.stream) {
      const isChat = post.includes('What was measured?');
      return stream(
        route,
        isChat
          ? 'The study measured cognition.'
          : `The study reports brain fog [PMID: ${PIPELINE_PUBMED_ARTICLE.pmid}].`,
      );
    }
    return json(route, {
      model: ANSWERING_MODEL,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: isQuery ? QUERY_GEN_JSON : RANKING_JSON },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20, cost: 0 },
    });
  };
  await page.route(
    (url) => url.hostname === 'openrouter.ai',
    (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': '*, Authorization',
            'Access-Control-Allow-Methods': 'GET, POST',
          },
        });
      }
      switch (url.pathname) {
        case '/auth':
          return fulfillAuthCallback(route, page, url, tamperState);
        case '/api/v1/auth/keys':
          authKeyExchangeCount += 1;
          return json(route, { key: OPENROUTER_KEY });
        case '/api/v1/key':
          return json(route, {
            data: {
              limit_remaining: null,
              usage: 0,
              is_free_tier: true,
              free_model_daily_requests: { used: 8, limit: 50, remaining: 42 },
            },
          });
        case '/api/v1/chat/completions':
          return answerModel(route);
        case '/api/v1/models':
        case '/api/v1/models/user':
          return json(route, { data: MODELS });
        default:
          return json(
            route,
            { error: { code: 404, message: `Unexpected OpenRouter path: ${url.pathname}` } },
            404,
          );
      }
    },
  );
  return {
    sent,
    get authKeyExchanges() {
      return authKeyExchangeCount;
    },
  };
}
