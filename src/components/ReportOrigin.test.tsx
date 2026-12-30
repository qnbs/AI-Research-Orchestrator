import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReportGenerationProvenance } from '../types';
import { ReportOrigin } from './ReportOrigin';

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, values?: object) => (values ? `${key}${JSON.stringify(values)}` : key),
    lang: 'en',
  }),
}));

const show = (provenance?: Partial<ReportGenerationProvenance>) =>
  render(<ReportOrigin provenance={provenance as ReportGenerationProvenance | undefined} />)
    .container;

describe('ReportOrigin', () => {
  it('names the models that answered, not the requested one', () => {
    show({ providerId: 'openrouter', model: 'openrouter/free', answeredBy: ['a/one', 'b/two'] });
    const line = screen.getByText(/report\.origin\.answered/);
    expect(line).toHaveTextContent('a/one, b/two');
    expect(line).not.toHaveTextContent('openrouter/free');
  });

  it('says that the model is only the requested one when no answer named one', () => {
    show({ providerId: 'openrouter', model: 'a/one', answeredBy: [] });
    expect(screen.getByText(/report\.origin\.requested/)).toHaveTextContent('a/one');
  });

  it.each([[{}], [{ model: '' }], [{ answeredBy: [''] }]])(
    'names only the provider when no model is known: %j',
    (details) => {
      const line = show({ providerId: 'openrouter', ...details });
      expect(line).toHaveTextContent('report.origin.provider');
      expect(line).not.toHaveTextContent('"model"');
    },
  );

  it.each([
    [{ dataCollection: 'deny', zdr: true }, ['noCollection', 'zdr'], []],
    [{ dataCollection: 'deny', zdr: false }, ['noCollection'], ['zdr']],
    [{ dataCollection: 'allow', zdr: false }, ['origin.collection'], ['noCollection', 'zdr']],
  ] as const)('shows the privacy rules %j', (openRouterPrivacy, shown, hidden) => {
    const line = show({ providerId: 'openrouter', answeredBy: ['a/one'], openRouterPrivacy });
    for (const text of shown) expect(line).toHaveTextContent(text);
    for (const text of hidden) expect(line).not.toHaveTextContent(text);
  });

  it.each([
    [0, '"amount":"0"'],
    [0.01234, '"amount":"0.0123"'],
  ])('shows a reported cost of %d', (costUsd, text) => {
    expect(show({ providerId: 'openrouter', answeredBy: ['a/one'], costUsd })).toHaveTextContent(
      text,
    );
  });

  it('shows no cost when none was reported', () => {
    expect(show({ providerId: 'openrouter', answeredBy: ['a/one'] })).not.toHaveTextContent(
      'report.origin.cost',
    );
  });

  it.each([[undefined], [{}], [{ providerId: 'heuristic' as const }]])(
    'shows nothing for %j',
    (provenance) => {
      expect(show(provenance)).toBeEmptyDOMElement();
    },
  );

  it('survives damaged details and names an unknown provider by its id', () => {
    show({
      providerId: 'future-ai',
      model: 'x/y',
      answeredBy: 'x/y',
      costUsd: null,
    } as unknown as Partial<ReportGenerationProvenance>);
    const line = screen.getByText(/report\.origin\.requested/);
    expect(line).toHaveTextContent('future-ai');
    expect(line).not.toHaveTextContent('cost');
  });
});
