import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENAI_DEFAULT_MODEL } from '../../services/providers/modelCatalog';
import { ModelField } from './ModelField';
import type { ModelList } from './useModelList';

const { useModelList } = vi.hoisted(() => ({ useModelList: vi.fn<() => ModelList>() }));
vi.mock('./useModelList', () => ({ useModelList }));
vi.mock('./SettingsViewContext', () => ({
  useSettingsView: () => ({
    tempSettings: { ai: { provider: 'openai', model: 'gpt-x' } },
    setTempSettings: vi.fn(),
    errors: {},
    t: (key: string, values?: Record<string, unknown>) =>
      values && 'count' in values ? `${key} ${String(values.count)}` : key,
  }),
}));

const show = (list: ModelList) => {
  useModelList.mockReturnValue(list);
  const { container } = render(<ModelField storedKey={null} />);
  return [...container.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'));
};

describe('ModelField', () => {
  beforeEach(() => useModelList.mockReset());

  it('offers the models of the provider and says how many there are', () => {
    expect(show({ status: 'loaded', models: ['gpt-a', 'gpt-b'] })).toEqual(['gpt-a', 'gpt-b']);
    expect(screen.getByRole('status')).toHaveTextContent('settings.ai.models_loaded 2');
  });

  it('keeps the built-in suggestions without a list', () => {
    expect(show({ status: 'fixed' })).toContain(OPENAI_DEFAULT_MODEL);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('says when the list could not be loaded', () => {
    expect(show({ status: 'failed' })).toContain(OPENAI_DEFAULT_MODEL);
    expect(screen.getByRole('status')).toHaveTextContent('settings.ai.models_failed');
  });
});
