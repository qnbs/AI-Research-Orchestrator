import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseOpenRouterModels } from '../../lib/openRouterModels';
import { OpenRouterModelChoice } from './OpenRouterModelChoice';

const { loadOpenRouterCatalog, view } = vi.hoisted(() => ({
  loadOpenRouterCatalog: vi.fn(),
  view: { model: '', openRouter: undefined as object | undefined, setTempSettings: vi.fn() },
}));
vi.mock('../../services/providers/openrouterCatalog', () => ({ loadOpenRouterCatalog }));
vi.mock('./SettingsViewContext', () => ({
  useSettingsView: () => ({
    tempSettings: { ai: { model: view.model, openRouter: view.openRouter } },
    setTempSettings: view.setTempSettings,
  }),
}));
vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, values: object = {}) => [key, ...Object.values(values)].join(' '),
    lang: 'en',
  }),
}));

const entry = (id: string, parameters = ['response_format']) => ({
  id,
  name: `Name of ${id}`,
  context_length: 1000,
  pricing: { prompt: '0', completion: '0' },
  supported_parameters: parameters,
});
const models = parseOpenRouterModels({
  data: [entry('a/one:free'), entry('b/two:free'), entry('c/plain:free', [])],
});
const show = (model: string, allowed: Set<string> | null = null) => {
  view.model = model;
  loadOpenRouterCatalog.mockResolvedValue({ loadedAt: 0, models, allowed });
  render(<OpenRouterModelChoice storedKey={null} />);
};
/** The model that the last change would store. */
const chosen = () =>
  view.setTempSettings.mock.calls.at(-1)?.[0]({
    ai: { model: view.model, openRouter: view.openRouter },
  }).ai;

beforeEach(() => {
  view.setTempSettings.mockReset();
  view.openRouter = undefined;
  loadOpenRouterCatalog.mockReset();
});

describe('OpenRouterModelChoice', () => {
  it.each([
    ['gone/x:free', null, 'openrouter.missing'],
    ['a/one:free', new Set(['b/two:free']), 'openrouter.blocked'],
    ['c/plain:free', null, 'openrouter.noJson'],
  ])('warns about %s and changes nothing by itself', async (model, allowed, message) => {
    show(model, allowed);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(view.setTempSettings).not.toHaveBeenCalled();

    fireEvent.click(within(alert).getByRole('button', { name: 'Name of b/two:free' }));
    expect(chosen()).toMatchObject({ model: 'b/two:free' });
    // The clicked button goes away with the warning.
    expect(screen.getByRole('button', { name: 'openrouter.choose' })).toHaveFocus();
  });

  it('forgets what the previous key allowed as soon as the key changes', async () => {
    view.model = 'a/one:free';
    const list = { loadedAt: 0, models };
    loadOpenRouterCatalog.mockResolvedValueOnce({ ...list, allowed: new Set(['b/two:free']) });
    const { rerender } = render(<OpenRouterModelChoice storedKey={null} />);
    await screen.findByRole('alert');
    loadOpenRouterCatalog.mockReturnValueOnce(new Promise(() => {}));
    rerender(<OpenRouterModelChoice storedKey={{ provider: 'openrouter' }} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('openrouter.catalog.loading');
  });

  it('does not warn about a model that only the account knows', async () => {
    show('own/preset', new Set(['own/preset']));
    await screen.findByRole('button', { name: 'openrouter.choose' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('searches and selects in the dialog, with the focus outside the search field', async () => {
    show('a/one:free');
    const open = await screen.findByRole('button', { name: 'openrouter.choose' });
    open.focus();
    fireEvent.click(open);
    const dialog = screen.getByRole('dialog', { name: 'openrouter.picker.title' });
    expect(document.activeElement).toBe(
      within(dialog).getAllByRole('button', { name: 'common.close' })[0],
    );
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'two' } });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: /Name of b\/two/ }));
    expect(chosen()).toMatchObject({ model: 'b/two:free' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(open);
  });

  it('says that a model costs money now, and takes the price only after a new choice', async () => {
    const priced = { ...entry('a/promo'), pricing: { prompt: '0.000001', completion: '0.000002' } };
    const catalog = { loadedAt: 0, models: parseOpenRouterModels({ data: [priced] }) };
    loadOpenRouterCatalog.mockResolvedValue({ ...catalog, allowed: null });
    view.model = 'a/promo';
    view.openRouter = { freeModel: 'a/promo' };
    render(<OpenRouterModelChoice storedKey={null} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('openrouter.nowPaid a/promo');
    expect(view.setTempSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'openrouter.choose' }));
    fireEvent.click(screen.getByRole('button', { name: /Name of a\/promo/ }));
    expect(chosen().openRouter).not.toHaveProperty('freeModel');
  });

  it('does not call an unknown price a price', async () => {
    const unknown = { ...entry('a/promo'), pricing: {} };
    const catalog = { loadedAt: 0, models: parseOpenRouterModels({ data: [unknown] }) };
    loadOpenRouterCatalog.mockResolvedValue({ ...catalog, allowed: null });
    view.model = 'a/promo';
    view.openRouter = { freeModel: 'a/promo' };
    render(<OpenRouterModelChoice storedKey={null} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('openrouter.noLongerFree a/promo');
  });

  it('remembers that a model cost nothing when it was chosen', async () => {
    loadOpenRouterCatalog.mockResolvedValue({
      loadedAt: 0,
      models: parseOpenRouterModels({ data: [entry('a/promo')] }),
      allowed: null,
    });
    view.model = 'x/other';
    render(<OpenRouterModelChoice storedKey={null} />);
    fireEvent.click(await screen.findByRole('button', { name: 'openrouter.choose' }));
    fireEvent.click(screen.getByRole('button', { name: /Name of a\/promo/ }));
    expect(chosen()).toMatchObject({ model: 'a/promo', openRouter: { freeModel: 'a/promo' } });
  });

  it('says when the account could not be checked, and still offers the list', async () => {
    view.model = 'a/one:free';
    const answer = { loadedAt: 0, models, allowed: null, isUnchecked: true };
    loadOpenRouterCatalog.mockResolvedValue(answer);
    render(<OpenRouterModelChoice storedKey={{ provider: 'openrouter' }} />);
    expect(await screen.findByText('openrouter.catalog.unchecked')).toBeVisible();
    expect(screen.getByRole('button', { name: 'openrouter.choose' })).toBeEnabled();
  });

  it('shows a tiny price as a price, and the last day as OpenRouter names it', async () => {
    const formatDate = vi.spyOn(Date.prototype, 'toLocaleDateString');
    const pricing = { prompt: '0.000000001', completion: '0.0000025' };
    const cheap = { ...entry('d/cheap'), pricing, expiration_date: '2027-01-01' };
    const catalog = { loadedAt: 0, models: parseOpenRouterModels({ data: [cheap] }) };
    loadOpenRouterCatalog.mockResolvedValue({ ...catalog, allowed: null, isUnchecked: false });
    view.model = 'd/cheap';
    render(<OpenRouterModelChoice storedKey={null} />);
    fireEvent.click(await screen.findByRole('button', { name: 'openrouter.choose' }));
    expect(screen.getByText('openrouter.model.price 0.001 2.5')).toBeVisible();
    // West of Greenwich, midnight UTC is still the day before.
    expect(formatDate).toHaveBeenCalledWith('en', { timeZone: 'UTC' });
    formatDate.mockRestore();
  });

  it('closes with Escape and changes nothing', async () => {
    show('a/one:free');
    fireEvent.click(await screen.findByRole('button', { name: 'openrouter.choose' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(view.setTempSettings).not.toHaveBeenCalled();
  });

  it('says when the list could not be loaded', async () => {
    loadOpenRouterCatalog.mockRejectedValue(new Error('offline'));
    render(<OpenRouterModelChoice storedKey={null} />);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('openrouter.catalog.failed'),
    );
  });
});
