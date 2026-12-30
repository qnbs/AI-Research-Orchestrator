import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiKeySettings } from './ApiKeySettings';

const view = vi.hoisted(() => ({ provider: 'gemini' }));
const keys = vi.hoisted(() => ({
  saveProviderApiKey: vi.fn(),
  getProviderApiKey: vi.fn(),
  removeProviderApiKey: vi.fn(),
  hasProviderApiKey: vi.fn(),
  validateApiKeyFormat: vi.fn(),
  saveNcbiApiKey: vi.fn(),
  getNcbiApiKey: vi.fn(),
  removeNcbiApiKey: vi.fn(),
}));
vi.mock('../../services/apiKeyService', () => keys);
vi.mock('./SettingsViewContext', () => ({
  useSettingsView: () => ({ tempSettings: { ai: { provider: view.provider } } }),
}));
vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));

const show = async (stored: string | null) => {
  keys.getNcbiApiKey.mockResolvedValue(stored);
  render(<ApiKeySettings />);
  return screen.findByRole('button', { name: 'apikey.ncbi.save' });
};

beforeEach(() => {
  for (const mock of Object.values(keys)) mock.mockReset().mockResolvedValue(undefined);
  keys.hasProviderApiKey.mockResolvedValue(false);
  view.provider = 'gemini';
});

describe('ApiKeySettings: the key of the provider', () => {
  const field = () => document.querySelector('#api-key-input') as HTMLInputElement;
  const enter = (value: string) => {
    fireEvent.change(field(), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'apikey.save' }));
  };

  it('stores only a key that looks right, and tells the rest of the settings', async () => {
    const onKeyChange = vi.fn();
    render(<ApiKeySettings onKeyChange={onKeyChange} />);
    await screen.findByText('apikey.status.provider_not_configured');
    expect(screen.getByRole('button', { name: 'apikey.save' })).toBeDisabled();

    keys.validateApiKeyFormat.mockReturnValue(false);
    enter('wrong');
    expect(await screen.findByText('apikey.invalid')).toBeVisible();
    expect(keys.saveProviderApiKey).not.toHaveBeenCalled();
    expect(field()).toHaveValue('wrong');

    keys.validateApiKeyFormat.mockReturnValue(true);
    enter(' right ');
    expect(await screen.findByText('apikey.saved')).toBeVisible();
    expect(keys.saveProviderApiKey).toHaveBeenCalledWith('gemini', 'right');
    expect(onKeyChange).toHaveBeenLastCalledWith(true, 'gemini');
    expect(field()).toHaveValue('');
  });

  it('keeps what was typed when storing fails', async () => {
    render(<ApiKeySettings />);
    await screen.findByText('apikey.status.provider_not_configured');
    keys.validateApiKeyFormat.mockReturnValue(true);
    keys.saveProviderApiKey.mockRejectedValue(new Error('no storage'));
    enter('right');
    expect(await screen.findByText('apikey.save_failed')).toBeVisible();
    expect(field()).toHaveValue('right');
    expect(screen.getByText('apikey.status.provider_not_configured')).toBeVisible();
  });

  it('shows a stored key only when asked, and removes it', async () => {
    keys.hasProviderApiKey.mockResolvedValue(true);
    keys.getProviderApiKey.mockResolvedValue('secret');
    render(<ApiKeySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'apikey.reveal' }));
    await vi.waitFor(() => expect(field()).toHaveValue('secret'));
    expect(field().type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'apikey.hide' }));
    expect(field().type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'apikey.remove' }));
    expect(await screen.findByText('apikey.removed')).toBeVisible();
    expect(keys.removeProviderApiKey).toHaveBeenCalledWith('gemini');
    expect(screen.getByText('apikey.status.provider_not_configured')).toBeVisible();
  });

  it('notices a key that the sign-in has stored', async () => {
    view.provider = 'openrouter';
    render(<ApiKeySettings />);
    expect(await screen.findByRole('button', { name: 'openrouter.signIn' })).toBeVisible();
    keys.hasProviderApiKey.mockResolvedValue(true);
    act(() => void window.dispatchEvent(new Event('aro-openrouter-signed-in')));
    expect(await screen.findByText('apikey.status.provider_configured')).toBeVisible();
  });

  it('ignores a late answer for a provider that is no longer shown', async () => {
    let finish = () => {};
    keys.validateApiKeyFormat.mockReturnValue(true);
    keys.saveProviderApiKey.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const { rerender } = render(<ApiKeySettings />);
    await screen.findByText('apikey.status.provider_not_configured');
    enter('for-gemini');
    view.provider = 'openai';
    rerender(<ApiKeySettings />);
    await act(async () => finish());
    expect(screen.getByText('apikey.status.provider_not_configured')).toBeVisible();
    expect(screen.queryByText('apikey.saved')).toBeNull();
  });

  it('never shows the key of one provider in the field of another', async () => {
    let answer = (_key: string) => {};
    keys.hasProviderApiKey.mockResolvedValue(true);
    keys.getProviderApiKey.mockReturnValue(new Promise<string>((resolve) => (answer = resolve)));
    const { rerender } = render(<ApiKeySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'apikey.reveal' }));
    view.provider = 'openai';
    rerender(<ApiKeySettings />);
    await screen.findByText('apikey.status.provider_configured');
    await act(async () => answer('gemini-secret'));
    expect(field()).toHaveValue('');
  });

  it('asks for no key where none is needed', async () => {
    view.provider = 'heuristic';
    render(<ApiKeySettings />);
    expect(await screen.findByText('apikey.provider.heuristic_desc')).toBeVisible();
    expect(field()).toBeNull();
    expect(keys.hasProviderApiKey).not.toHaveBeenCalled();
  });
});

describe('ApiKeySettings: the NCBI key', () => {
  it('stores the key without spaces around it', async () => {
    const save = await show(null);
    expect(screen.getByText('apikey.ncbi.not_configured')).toBeVisible();
    fireEvent.change(document.querySelector('#ncbi-api-key') as Element, {
      target: { value: '  abc  ' },
    });
    fireEvent.click(save);
    expect(await screen.findByText('apikey.ncbi.saved')).toBeVisible();
    expect(keys.saveNcbiApiKey).toHaveBeenCalledWith('abc');
    expect(screen.getByText('apikey.ncbi.configured')).toBeVisible();
  });

  it('says that the key is gone after an empty one was saved', async () => {
    const save = await show('abc');
    fireEvent.change(document.querySelector('#ncbi-api-key') as Element, {
      target: { value: ' ' },
    });
    fireEvent.click(save);
    expect(await screen.findByText('apikey.ncbi.removed')).toBeVisible();
    expect(screen.getByText('apikey.ncbi.not_configured')).toBeVisible();
  });

  it('removes the key', async () => {
    await show('abc');
    fireEvent.click(screen.getByRole('button', { name: 'apikey.remove' }));
    expect(await screen.findByText('apikey.ncbi.removed')).toBeVisible();
    expect(keys.removeNcbiApiKey).toHaveBeenCalledOnce();
    expect(document.querySelector('#ncbi-api-key')).toHaveValue('');
  });

  it('says that a change failed even if the provider was changed meanwhile', async () => {
    let fail = (_error: Error) => {};
    keys.saveNcbiApiKey.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    keys.getNcbiApiKey.mockResolvedValue('abc');
    const { rerender } = render(<ApiKeySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'apikey.ncbi.save' }));
    view.provider = 'openai';
    rerender(<ApiKeySettings />);
    await act(async () => fail(new Error('no storage')));
    expect(await screen.findByText('apikey.ncbi.save_failed')).toBeVisible();
  });

  it('keeps the key and says so when a change fails', async () => {
    const save = await show('abc');
    keys.removeNcbiApiKey.mockRejectedValue(new Error('no storage'));
    fireEvent.click(screen.getByRole('button', { name: 'apikey.remove' }));
    expect(await screen.findByText('apikey.ncbi.remove_failed')).toBeVisible();
    expect(screen.getByText('apikey.ncbi.configured')).toBeVisible();

    keys.saveNcbiApiKey.mockRejectedValue(new Error('no storage'));
    fireEvent.click(save);
    expect(await screen.findByText('apikey.ncbi.save_failed')).toBeVisible();
  });
});
