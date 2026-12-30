import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenRouterSwitchHint } from './OpenRouterSwitchHint';

const { view, keys, dispatch } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  view: { ai: {} as Record<string, unknown>, setTempSettings: vi.fn() },
  keys: { moveProviderApiKey: vi.fn() },
}));
// The real format check: it must be asked about OpenRouter, not about OpenAI.
vi.mock('../../services/apiKeyService', async (original) => ({
  ...(await original<typeof import('../../services/apiKeyService')>()),
  ...keys,
}));
vi.mock('../../store/hooks', () => ({ useAppDispatch: () => dispatch }));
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
  keys.moveProviderApiKey.mockResolvedValue('moved');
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
    const [from, to, belongsThere] = keys.moveProviderApiKey.mock.calls[0];
    expect([from, to]).toEqual(['openai', 'openrouter']);
    const random = '0'.repeat(48);
    expect(belongsThere(`sk-or-v1-${random}`)).toBe(true);
    expect(belongsThere(`sk-proj-${random}`)).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('says which key is used when there are two different ones', async () => {
    keys.moveProviderApiKey.mockResolvedValue('occupied');
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(dispatch.mock.calls[0][0].payload.message).toBe('openrouter.switch.otherKey');
  });

  it('does not replace another provider that was chosen in the meantime', async () => {
    render(<OpenRouterSwitchHint />);
    await switchOver();
    const changed = { ai: { ...view.ai, provider: 'anthropic' } };
    expect(view.setTempSettings.mock.calls[0][0](changed)).toBe(changed);
  });

  it('leaves the focus on the provider when the button disappears', async () => {
    render(
      <>
        <select id="ai-provider" aria-label="provider" />
        <OpenRouterSwitchHint />
      </>,
    );
    await switchOver();
    expect(screen.getByLabelText('provider')).toHaveFocus();
  });

  it('changes no setting and says so when the key cannot be moved', async () => {
    keys.moveProviderApiKey.mockRejectedValue(new Error('full'));
    render(<OpenRouterSwitchHint />);
    fireEvent.click(screen.getByRole('button', { name: 'openrouter.switch' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('openrouter.switch.failed');
    expect(view.setTempSettings).not.toHaveBeenCalled();
  });
});
