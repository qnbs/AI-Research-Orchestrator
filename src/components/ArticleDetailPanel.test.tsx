import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ArticleDetailPanel } from './ArticleDetailPanel';
import type { AggregatedArticle } from '../types';

const mockUpdateTags = vi.fn<(pmid: string, tags: string[]) => Promise<void>>();

vi.mock('../contexts/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      ai: {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        temperature: 0.3,
        persona: '',
        language: 'en',
        forceHeuristic: true,
        researchAssistant: { authorSearchLimit: 25 },
      },
    },
  }),
}));

vi.mock('../contexts/KnowledgeBaseContext', () => ({
  useKnowledgeBase: () => ({
    updateTags: mockUpdateTags,
  }),
}));

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (k: string) => k, lang: 'en' as const }),
}));

vi.mock('../hooks/useFocusTrap', () => ({
  useFocusTrap: () => ({ current: null }),
}));

function makeArticle(overrides: Partial<AggregatedArticle> = {}): AggregatedArticle {
  return {
    pmid: '1001',
    title: 'Sample Article',
    authors: 'Author A',
    journal: 'Journal X',
    pubYear: '2026',
    summary: 'Abstract text',
    relevanceScore: 88,
    relevanceExplanation: 'Relevant',
    keywords: [],
    isOpenAccess: true,
    customTags: ['existing'],
    sourceTitle: 'Sample Report',
    sourceId: 'report-1',
    ...overrides,
  };
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPanel(article: AggregatedArticle = makeArticle()) {
  return render(
    <ArticleDetailPanel
      article={article}
      onClose={vi.fn()}
      findRelatedInsights={() => []}
      onAnalyzeJournal={vi.fn()}
    />,
  );
}

describe('ArticleDetailPanel tag persistence guards', () => {
  beforeEach(() => {
    mockUpdateTags.mockReset();
  });

  it('preserves newer typed input when an older tag-save resolves later', async () => {
    const firstWrite = deferred<void>();
    mockUpdateTags.mockImplementationOnce(() => firstWrite.promise);
    renderPanel();

    const input = screen.getByPlaceholderText('article.add_tag') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'alpha' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    fireEvent.change(input, { target: { value: 'beta-in-progress' } });
    await act(async () => {
      firstWrite.resolve();
      await firstWrite.promise;
    });

    expect(input.value).toBe('beta-in-progress');
  });

  it('clears input on success when unchanged and keeps input on failure', async () => {
    mockUpdateTags.mockRejectedValueOnce(new Error('quota exceeded'));
    mockUpdateTags.mockResolvedValueOnce(undefined);
    renderPanel();

    const input = screen.getByPlaceholderText('article.add_tag') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'retry-tag' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(mockUpdateTags).toHaveBeenCalledTimes(1));
    expect(input.value).toBe('retry-tag');

    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('does not throw on delayed resolution after unmount', async () => {
    const write = deferred<void>();
    mockUpdateTags.mockImplementationOnce(() => write.promise);
    const { unmount } = renderPanel();

    const input = screen.getByPlaceholderText('article.add_tag');
    fireEvent.change(input, { target: { value: 'late-tag' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    unmount();
    await act(async () => {
      write.resolve();
      await write.promise;
    });

    expect(mockUpdateTags).toHaveBeenCalledWith('1001', ['existing', 'late-tag']);
  });

  it('resets input on article switch and ignores late ack from previous article', async () => {
    const articleAWrite = deferred<void>();
    mockUpdateTags.mockImplementationOnce(() => articleAWrite.promise);
    const { rerender } = renderPanel(makeArticle({ pmid: 'A', customTags: [] }));

    const input = screen.getByPlaceholderText('article.add_tag') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'shared-name' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    rerender(
      <ArticleDetailPanel
        article={makeArticle({ pmid: 'B', customTags: [] })}
        onClose={vi.fn()}
        findRelatedInsights={() => []}
        onAnalyzeJournal={vi.fn()}
      />,
    );
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: 'shared-name' } });
    await act(async () => {
      articleAWrite.resolve();
      await articleAWrite.promise;
    });

    expect(input.value).toBe('shared-name');
  });

  it('serializes concurrent tag writes so neither update is lost and failed writes do not pollute subsequent updates', async () => {
    const first = deferred<void>();
    const second = deferred<void>();
    const third = deferred<void>();
    mockUpdateTags
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
      .mockImplementationOnce(() => third.promise);

    renderPanel(makeArticle({ pmid: '2002', customTags: ['base'] }));
    const input = screen.getByPlaceholderText('article.add_tag');

    fireEvent.change(input, { target: { value: 'failed-tag' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'kept-tag' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'second-tag' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(mockUpdateTags).toHaveBeenCalledTimes(1));
    expect(mockUpdateTags).toHaveBeenNthCalledWith(1, '2002', ['base', 'failed-tag']);

    await act(async () => {
      first.reject(new Error('disk full'));
      await first.promise.catch(() => {});
    });

    await waitFor(() => expect(mockUpdateTags).toHaveBeenCalledTimes(2));
    expect(mockUpdateTags).toHaveBeenNthCalledWith(2, '2002', ['base', 'kept-tag']);

    await act(async () => {
      second.resolve();
      await second.promise;
    });

    await waitFor(() => expect(mockUpdateTags).toHaveBeenCalledTimes(3));
    expect(mockUpdateTags).toHaveBeenNthCalledWith(3, '2002', ['base', 'kept-tag', 'second-tag']);

    await act(async () => {
      third.resolve();
      await third.promise;
    });
  });
});
