import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Settings } from '../../types';
import { useModelList, type StoredKey } from './useModelList';

const { listModels } = vi.hoisted(() => ({ listModels: vi.fn() }));
vi.mock('../../services/providers/factory', () => ({
  getProvider: vi.fn(async () => ({ listModels })),
}));

const ai = (change: Partial<Settings['ai']> = {}) =>
  ({
    provider: 'openai',
    customBaseUrl: '',
    approvedEndpointOrigin: '',
    ...change,
  }) as Settings['ai'];
const KEY: StoredKey = { provider: 'openai' };
const settle = () => act(() => vi.advanceTimersByTimeAsync(600));
const render = (settings: Settings['ai'], key: StoredKey | null) =>
  renderHook(
    (props: { ai: Settings['ai']; key: StoredKey | null }) => useModelList(props.ai, props.key),
    {
      initialProps: { ai: settings, key },
    },
  );

describe('useModelList', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    listModels.mockReset().mockResolvedValue(['gpt-a']);
  });
  afterEach(() => vi.useRealTimers());

  it('asks for nothing without a key', async () => {
    const { result } = render(ai(), null);
    await settle();
    expect(listModels).not.toHaveBeenCalled();
    expect(result.current).toEqual({ status: 'fixed' });
  });

  it('asks for nothing while the endpoint is not approved', async () => {
    const { result } = render(ai({ customBaseUrl: 'https://api.openai.com/v1' }), KEY);
    await settle();
    expect(listModels).not.toHaveBeenCalled();
    expect(result.current).toEqual({ status: 'fixed' });
  });

  it('loads the list with a key and again after the key changed', async () => {
    const { result, rerender } = render(ai(), KEY);
    await settle();
    expect(result.current).toEqual({ status: 'loaded', models: ['gpt-a'] });
    listModels.mockResolvedValue(['gpt-b']);
    rerender({ ai: ai(), key: { provider: 'openai' } });
    await settle();
    expect(result.current).toEqual({ status: 'loaded', models: ['gpt-b'] });
  });

  it('drops the list at once when the key is removed or the provider changes', async () => {
    const { result, rerender } = render(ai(), KEY);
    await settle();
    rerender({ ai: ai({ provider: 'anthropic' }), key: KEY });
    expect(result.current).toEqual({ status: 'fixed' });
    rerender({ ai: ai(), key: null });
    expect(result.current).toEqual({ status: 'fixed' });
  });

  it.each([
    ['an error', () => listModels.mockRejectedValue(new Error('offline'))],
    ['an empty list', () => listModels.mockResolvedValue([])],
  ])('keeps the built-in suggestions after %s', async (_name, prepare) => {
    prepare();
    const { result } = render(ai(), KEY);
    await settle();
    expect(result.current).toEqual({ status: 'failed' });
  });

  it('cancels a running request when the settings close', async () => {
    listModels.mockReturnValue(new Promise(() => {}));
    const { result, unmount } = render(ai(), KEY);
    await settle();
    expect(result.current).toEqual({ status: 'loading' });
    const { signal } = listModels.mock.calls[0]?.[0] as { signal: AbortSignal };
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
