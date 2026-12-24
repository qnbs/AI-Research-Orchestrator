import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  loadOpenRouterCatalog,
  reloadOpenRouterCatalogForTests,
} from '../../services/providers/openrouterCatalog';
import { useAcceptsTemperature } from './useAcceptsTemperature';

vi.mock('../../services/apiKeyService', () => ({ getProviderApiKey: async () => null }));

const MODEL = '~google/gemini-carbon-latest';

beforeEach(() => {
  localStorage.clear();
  reloadOpenRouterCatalogForTests();
  const data = [{ id: MODEL, supported_parameters: ['temperature'] }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ data }))),
  );
});
afterEach(() => vi.unstubAllGlobals());

it('follows the model list of OpenRouter as soon as it is loaded', async () => {
  const { result } = renderHook(() => useAcceptsTemperature('openrouter', MODEL));
  expect(result.current).toBe(false);
  await act(async () => {
    await loadOpenRouterCatalog();
  });
  expect(result.current).toBe(true);
});

it('keeps the fixed rules for the other providers', () => {
  const { result } = renderHook(() => useAcceptsTemperature('gemini', 'gemini-2.5-flash'));
  expect(result.current).toBe(true);
});
