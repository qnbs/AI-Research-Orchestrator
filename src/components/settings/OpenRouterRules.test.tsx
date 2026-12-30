import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../lib/errors';
import type { OpenRouterSettings } from '../../lib/openRouterPolicy';
import { OpenRouterAccountPanel } from './OpenRouterAccountPanel';
import { OpenRouterRules } from './OpenRouterRules';

const { view, loadOpenRouterAccount } = vi.hoisted(() => ({
  view: {
    openRouter: undefined as unknown,
    setTempSettings: vi.fn(),
    heldRunLimit: undefined as string | undefined,
    holdRunLimit: vi.fn(),
  },
  loadOpenRouterAccount: vi.fn(),
}));
vi.mock('../../services/providers/openrouterAccount', () => ({ loadOpenRouterAccount }));
vi.mock('./SettingsViewContext', () => ({
  useSettingsView: () => ({
    tempSettings: { ai: { openRouter: view.openRouter } },
    setTempSettings: view.setTempSettings,
    heldRunLimit: view.heldRunLimit,
    holdRunLimit: view.holdRunLimit,
  }),
}));
vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: object) => (params ? `${key} ${JSON.stringify(params)}` : key),
    lang: 'en',
  }),
}));
const changed = (): OpenRouterSettings | undefined =>
  view.setTempSettings.mock.calls.at(-1)?.[0]({ ai: { openRouter: view.openRouter } }).ai
    .openRouter;

beforeEach(() => {
  view.openRouter = undefined;
  view.setTempSettings.mockReset();
  view.heldRunLimit = undefined;
  view.holdRunLimit.mockReset();
  loadOpenRouterAccount.mockReset();
});

describe('OpenRouterRules', () => {
  it('starts strict and allows collection only after the question', () => {
    render(<OpenRouterRules />);
    const toggle = screen.getByRole('switch', { name: 'openrouter.collection' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(view.setTempSettings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(view.setTempSettings).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'openrouter.collection.allow' }));
    expect(changed()?.dataCollection).toBe('allow');
  });

  it('switches the protection on again without a question', () => {
    view.openRouter = { dataCollection: 'allow', zdr: false, maxRunUsd: null };
    render(<OpenRouterRules />);
    fireEvent.click(screen.getByRole('switch', { name: 'openrouter.collection' }));
    expect(changed()?.dataCollection).toBe('deny');
  });

  it('applies a limit with a comma and holds back what is not a number', () => {
    const { rerender } = render(<OpenRouterRules />);
    const input = screen.getByLabelText('openrouter.limit');
    fireEvent.change(input, { target: { value: '0,5' } });
    expect(changed()?.maxRunUsd).toBe(0.5);
    expect(view.holdRunLimit).toHaveBeenLastCalledWith(undefined);

    view.setTempSettings.mockClear();
    fireEvent.change(input, { target: { value: '$0.50' } });
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(view.holdRunLimit).toHaveBeenLastCalledWith('$0.50');
    view.heldRunLimit = '$0.50';
    rerender(<OpenRouterRules />);
    expect(input).toHaveValue('$0.50');
    expect(input).toBeInvalid();
    expect(screen.getByText('openrouter.limit.invalid')).toHaveClass('text-danger');

    fireEvent.change(input, { target: { value: '' } });
    expect(changed()?.maxRunUsd).toBeNull();
  });

  it.each(['0x10', '1e3', '-1', '.', '1.2.3', 'Infinity'])('holds back %s', (value) => {
    render(<OpenRouterRules />);
    fireEvent.change(screen.getByLabelText('openrouter.limit'), { target: { value } });
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(view.holdRunLimit).toHaveBeenLastCalledWith(value);
  });

  it('keeps an unfinished number on screen and follows a change from outside', () => {
    view.openRouter = { dataCollection: 'deny', zdr: false, maxRunUsd: 0 };
    const { rerender } = render(<OpenRouterRules />);
    const input = screen.getByLabelText('openrouter.limit');
    fireEvent.change(input, { target: { value: '0.' } });
    expect(input).toHaveValue('0.');
    expect(changed()?.maxRunUsd).toBe(0);

    view.openRouter = { dataCollection: 'deny', zdr: false, maxRunUsd: 2 };
    rerender(<OpenRouterRules />);
    expect(input).toHaveValue('2');
  });
});

describe('OpenRouterAccountPanel', () => {
  const check = () => fireEvent.click(screen.getByRole('button'));

  it('shows the limits and forgets them with another key', async () => {
    loadOpenRouterAccount.mockResolvedValue({
      limitRemaining: null,
      usage: 0.25,
      isFreeTier: true,
      freeRequests: { limit: 50, remaining: 42 },
    });
    const { rerender } = render(<OpenRouterAccountPanel storedKey={null} />);
    expect(loadOpenRouterAccount).not.toHaveBeenCalled();
    check();
    expect(await screen.findByText(/account\.free .*"remaining":42/)).toBeInTheDocument();
    expect(screen.getByText('openrouter.account.noLimit')).toBeInTheDocument();
    rerender(<OpenRouterAccountPanel storedKey={{ provider: 'openrouter' } as never} />);
    await waitFor(() => expect(screen.queryByText('openrouter.account.ok')).toBeNull());
  });

  it('leaves out what OpenRouter did not say', async () => {
    loadOpenRouterAccount.mockResolvedValue({ isFreeTier: false });
    render(<OpenRouterAccountPanel storedKey={null} />);
    check();
    expect(await screen.findByText('openrouter.account.ok')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('says that a key is missing', async () => {
    loadOpenRouterAccount.mockRejectedValue(
      new AppError({ code: 'NO_API_KEY', message: '', retryable: false }),
    );
    render(<OpenRouterAccountPanel storedKey={null} />);
    check();
    expect(await screen.findByText('openrouter.account.noKey')).toBeInTheDocument();
  });
});
