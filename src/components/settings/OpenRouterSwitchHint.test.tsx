import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenRouterSwitchHint } from './OpenRouterSwitchHint';

const { view, keys, vault } = vi.hoisted(() => ({
  vault: {} as Record<string, string | null>,
  view: { ai: {} as Record<string, unknown>, setTempSettings: vi.fn() },
  keys: {
    getProviderApiKey: vi.fn(),
    saveProviderApiKey: vi.fn(),
    removeProviderApiKey: vi.fn(),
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
  Object.assign(vault, { openai: 'sk-or-v1-old', openrouter: null });
  keys.getProviderApiKey.mockImplementation(async (slot: string) => vault[slot]);
  keys.saveProviderApiKey.mockImplementation(async (slot: string, key: string) => {
    vault[slot] = key;
  });
  keys.removeProviderApiKey.mockImplementation(async (slot: string) => {
    vault[slot] = null;
  });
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

  it('switches only when asked, keeps the model and moves the key', async () => {
    render(<OpenRouterSwitchHint />);
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(await switchOver()).toEqual({
      provider: 'openrouter',
      model: 'z-ai/glm-5.3:free',
      customBaseUrl: '',
      approvedEndpointOrigin: '',
    });
    expect(vault).toEqual({ openai: null, openrouter: 'sk-or-v1-old' });
  });

  it('keeps an existing OpenRouter key, but clears the one in the OpenAI slot', async () => {
    vault.openrouter = 'sk-or-v1-new';
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(vault).toEqual({ openai: null, openrouter: 'sk-or-v1-new' });
  });

  it('never touches a key of OpenAI', async () => {
    vault.openai = 'sk-proj-x';
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(vault).toEqual({ openai: 'sk-proj-x', openrouter: null });
  });

  it.each([
    ['cannot be stored', () => keys.saveProviderApiKey.mockRejectedValue(new Error('full'))],
    ['cannot be read again', () => keys.saveProviderApiKey.mockResolvedValue(undefined)],
    ['cannot be removed', () => keys.removeProviderApiKey.mockRejectedValue(new Error('locked'))],
  ])('changes no setting and says so when the key %s', async (_reason, breakIt) => {
    breakIt();
    render(<OpenRouterSwitchHint />);
    fireEvent.click(screen.getByRole('button', { name: 'openrouter.switch' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('openrouter.switch.failed');
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(vault.openai).toBe('sk-or-v1-old');
  });
});
