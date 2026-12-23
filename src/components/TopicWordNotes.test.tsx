import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportSearchLog } from './ReportSearchLog';
import { TopicLanguageHint } from './TopicWordNotes';

const mode = vi.hoisted(() => ({ current: 'heuristic' }));

vi.mock('../hooks/useInferenceMode', () => ({
  useInferenceMode: () => ({ mode: mode.current }),
}));
vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({
    lang: 'en',
    t: (key: string, values?: Record<string, string>) =>
      values ? `${key} ${Object.values(values).join('|')}` : key,
  }),
}));

describe('TopicLanguageHint', () => {
  beforeEach(() => {
    mode.current = 'heuristic';
  });

  it('names German words that would not be searched', () => {
    render(<TopicLanguageHint id="hint" topic="Wiedereingliederung nach Schlaganfall" />);
    expect(screen.getByText('topicWords.untranslated wiedereingliederung')).toBeInTheDocument();
  });

  it('names words of a German topic that are sent unchanged', () => {
    render(<TopicLanguageHint id="hint" topic="Wirkung von Metformin" />);
    expect(screen.getByText('topicWords.unverified metformin')).toBeInTheDocument();
  });

  it.each(['', 'misinformation on social media', 'Fehlinformationen in sozialen Medien'])(
    'stays silent for "%s"',
    (topic) => {
      const { container } = render(<TopicLanguageHint id="hint" topic={topic} />);
      expect(container.textContent).toBe('');
    },
  );

  it('stays silent when an AI provider writes the search', () => {
    mode.current = 'live';
    const { container } = render(<TopicLanguageHint id="hint" topic="Wiedereingliederung" />);
    expect(container.textContent).toBe('');
  });
});

describe('ReportSearchLog', () => {
  it('names each left out or unchecked topic word once', () => {
    const search = {
      query: 'stroke',
      explanation: '',
      untranslated: ['wiedereingliederung'],
      unverified: ['metformin'],
    };
    render(<ReportSearchLog searches={[search, { ...search, query: 'stroke OR x' }]} />);
    expect(screen.getAllByText('topicWords.untranslated wiedereingliederung')).toHaveLength(1);
    expect(screen.getAllByText('topicWords.unverified metformin')).toHaveLength(1);
  });
});
