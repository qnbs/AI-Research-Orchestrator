import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenRouterSwitchHint } from './OpenRouterSwitchHint';

const { view, keys } = vi.hoisted(() => ({
  view: { ai: {} as Record<string, unknown>, setTempSettings: vi.fn() },
  keys: {
    getProviderApiKey: vi.fn(),
    hasProviderApiKey: vi.fn(),
    saveProviderApiKey: vi.fn(),
    validateApiKeyFormat: (key: string) => key.startsWith('sk-or-'),
  },
}));
vi.mock('../../services/apiKeyService', () => keys);
vi.mock('./SettingsViewContext', () => ({
  useSettingsView: () => ({
    tempSettings: { ai: view.ai },
    setTempSettings: view.setTempSettings,
  }),
}));
vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));

const switchOver = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'openrouter.switch' }));
  await waitFor(() => expect(view.setTempSettings).toHaveBeenCalled());
  return view.setTempSettings.mock.calls[0][0]({ ai: view.ai }).ai;
};

beforeEach(() => {
  vi.clearAllMocks();
  view.ai = {
    provider: 'openai',
    model: 'z-ai/glm-5.3:free',
    customBaseUrl: 'https://openrouter.ai/api/v1',
    approvedEndpointOrigin: 'https://openrouter.ai',
  };
  keys.hasProviderApiKey.mockResolvedValue(false);
  keys.getProviderApiKey.mockResolvedValue('sk-or-v1-old');
});

describe('OpenRouterSwitchHint', () => {
  it.each([
    { provider: 'openai', customBaseUrl: '' },
    { provider: 'openai', customBaseUrl: 'https://openrouter.ai.example/v1' },
    { provider: 'openrouter', customBaseUrl: '' },
  ])('stays away for %o', (ai) => {
    view.ai = ai;
    const { container } = render(<OpenRouterSwitchHint />);
    expect(container).toBeEmptyDOMElement();
  });

  it('switches only when asked, and keeps model and key', async () => {
    render(<OpenRouterSwitchHint />);
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(await switchOver()).toEqual({
      provider: 'openrouter',
      model: 'z-ai/glm-5.3:free',
      customBaseUrl: '',
      approvedEndpointOrigin: '',
    });
    expect(keys.saveProviderApiKey).toHaveBeenCalledWith('openrouter', 'sk-or-v1-old');
  });

  it.each([
    ['an OpenRouter key exists already', true, 'sk-or-v1-old'],
    ['the key belongs to OpenAI', false, 'sk-proj-x'],
  ])('copies no key when %s', async (_reason, exists, key) => {
    keys.hasProviderApiKey.mockResolvedValue(exists);
    keys.getProviderApiKey.mockResolvedValue(key);
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(keys.saveProviderApiKey).not.toHaveBeenCalled();
  });
});
