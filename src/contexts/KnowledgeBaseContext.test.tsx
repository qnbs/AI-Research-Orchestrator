import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { KnowledgeBaseProvider, useKnowledgeBase } from './KnowledgeBaseContext';
import knowledgeBaseReducer from '../store/slices/knowledgeBaseSlice';
import uiReducer from '../store/slices/uiSlice';
import * as databaseService from '../services/databaseService';
import type {
  ResearchInput,
  ResearchReport,
  KnowledgeBaseEntry,
  AuthorProfile,
  AuthorProfileInput,
  JournalProfile,
} from '../types';
import { KnowledgeBasePersistError } from '../lib/knowledgeBasePersistError';

const minimalAuthorProfile: AuthorProfile = {
  name: 'Author',
  affiliations: [],
  metrics: {
    hIndex: null,
    totalCitations: null,
    publicationCount: 0,
    publicationsPerYear: {},
    publicationsAsFirstAuthor: 0,
    publicationsAsLastAuthor: 0,
  },
  careerSummary: '',
  coreConcepts: [],
  publications: [],
};

const minimalJournalProfile: JournalProfile = {
  name: 'Journal',
  issn: '',
  description: '',
  oaPolicy: '',
  focusAreas: [],
};

vi.mock('../hooks/useDemoKnowledgeBaseSeed', () => ({
  useDemoKnowledgeBaseSeed: vi.fn(),
}));

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (k: string) => k, lang: 'en' as const }),
}));

vi.mock('../services/databaseService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/databaseService')>();
  return {
    ...actual,
    getAllEntries: vi.fn().mockResolvedValue([]),
    addEntry: vi.fn().mockResolvedValue(undefined),
    updateEntry: vi.fn().mockResolvedValue(1),
    deleteEntries: vi.fn().mockResolvedValue(undefined),
    bulkAddEntries: vi.fn().mockResolvedValue(undefined),
    bulkUpdateEntriesInTransaction: vi.fn().mockResolvedValue(undefined),
  };
});

function makeTestStore() {
  return configureStore({
    reducer: { knowledgeBase: knowledgeBaseReducer, ui: uiReducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
  });
}

const minimalReport: ResearchReport = {
  synthesis: '',
  generatedQueries: [],
  rankedArticles: [],
  aiGeneratedInsights: [],
  overallKeywords: [],
};

const minimalInput: ResearchInput = {
  researchTopic: 'Test topic',
  dateRange: 'any',
  articleTypes: [],
  synthesisFocus: 'overview',
  maxArticlesToScan: 1,
  topNToSynthesize: 1,
};

function createWrapper(store: ReturnType<typeof makeTestStore>) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <Provider store={store}>
        <KnowledgeBaseProvider>{children}</KnowledgeBaseProvider>
      </Provider>
    );
  };
}

async function mountKnowledgeBase() {
  const store = makeTestStore();
  const hook = renderHook(() => useKnowledgeBase(), {
    wrapper: createWrapper(store),
  });
  await waitFor(() => {
    expect(store.getState().knowledgeBase.isLoading).toBe(false);
  });
  return { store, result: hook.result };
}

async function captureRejection(action: () => Promise<unknown>): Promise<unknown> {
  let caught: unknown;
  await act(async () => {
    try {
      await action();
    } catch (error) {
      caught = error;
    }
  });
  return caught;
}

describe('KnowledgeBaseProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(databaseService.getAllEntries).mockResolvedValue([]);
    vi.mocked(databaseService.addEntry).mockImplementation(
      () => Promise.resolve('entry-id') as unknown as ReturnType<typeof databaseService.addEntry>,
    );
    vi.mocked(databaseService.updateEntry).mockResolvedValue(1);
    vi.mocked(databaseService.bulkAddEntries).mockImplementation(
      () => Promise.resolve() as unknown as ReturnType<typeof databaseService.bulkAddEntries>,
    );
  });

  it('saveReport rejects when addKbEntry fails and dispatches an error notification (F-01)', async () => {
    vi.mocked(databaseService.addEntry).mockRejectedValueOnce(new Error('indexeddb failed'));
    const { store, result } = await mountKnowledgeBase();

    const caught = await captureRejection(() =>
      result.current.saveReport(minimalInput, minimalReport),
    );
    expect(caught).toBeInstanceOf(KnowledgeBasePersistError);

    await waitFor(() => {
      const n = store.getState().ui.notification;
      expect(n?.type).toBe('error');
      expect(n?.message).toBe('settings.kb.notification.save_failed');
    });
  });

  it('addKnowledgeBaseEntries rejects when importKbEntries fails', async () => {
    vi.mocked(databaseService.bulkAddEntries).mockRejectedValueOnce(
      new Error('bulk import failed'),
    );
    const { store, result } = await mountKnowledgeBase();
    const dummyEntry: KnowledgeBaseEntry = {
      id: 'e1',
      timestamp: 1,
      sourceType: 'research',
      title: 't',
      articles: [],
      input: minimalInput,
      report: minimalReport,
    };

    const importErr = await captureRejection(() =>
      result.current.addKnowledgeBaseEntries([dummyEntry]),
    );
    expect(importErr).toBeInstanceOf(KnowledgeBasePersistError);

    await waitFor(() => {
      expect(store.getState().ui.notification?.type).toBe('error');
      expect(store.getState().ui.notification?.message).toBe(
        'settings.kb.notification.import_failed',
      );
    });
  });

  it('saveAuthorProfile succeeds without error notification when persistence succeeds', async () => {
    const { store, result } = await mountKnowledgeBase();

    await act(async () => {
      const input: AuthorProfileInput = { authorName: 'Author' };
      await result.current.saveAuthorProfile(input, minimalAuthorProfile);
    });

    expect(store.getState().ui.notification?.type).not.toBe('error');
  });

  it('saveAuthorProfile rejects with KnowledgeBasePersistError when addEntry fails', async () => {
    vi.mocked(databaseService.addEntry).mockRejectedValueOnce(new Error('indexeddb failed'));
    const { store, result } = await mountKnowledgeBase();

    const caught = await captureRejection(() =>
      result.current.saveAuthorProfile({ authorName: 'Author' }, minimalAuthorProfile),
    );
    expect(caught).toBeInstanceOf(KnowledgeBasePersistError);

    await waitFor(() => {
      expect(store.getState().ui.notification?.message).toBe(
        'settings.kb.notification.save_failed',
      );
    });
  });

  it('saveJournalProfile rejects with KnowledgeBasePersistError when addEntry fails', async () => {
    vi.mocked(databaseService.addEntry).mockRejectedValueOnce(new Error('indexeddb failed'));
    const { result } = await mountKnowledgeBase();

    const caught = await captureRejection(() =>
      result.current.saveJournalProfile(minimalJournalProfile, []),
    );
    expect(caught).toBeInstanceOf(KnowledgeBasePersistError);
  });

  it('updateTags rejects with KnowledgeBasePersistError when bulk update fails', async () => {
    const seededArticle = {
      pmid: '12345',
      title: 'Article',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 90,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const seededEntry: KnowledgeBaseEntry = {
      id: 'entry-with-article',
      timestamp: 1,
      sourceType: 'research',
      title: 'Seeded',
      articles: [seededArticle],
      input: minimalInput,
      report: {
        ...minimalReport,
        rankedArticles: [seededArticle],
      },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([seededEntry]);
    vi.mocked(databaseService.bulkUpdateEntriesInTransaction).mockRejectedValueOnce(
      new Error('quota exceeded'),
    );
    const { store, result } = await mountKnowledgeBase();

    const caught = await captureRejection(() => result.current.updateTags('12345', ['priority']));
    expect(caught).toBeInstanceOf(KnowledgeBasePersistError);

    await waitFor(() => {
      expect(store.getState().ui.notification?.message).toBe(
        'settings.kb.notification.save_failed',
      );
    });
  });

  it.each([
    ['confirms a renamed entry', false, 'settings.kb.notification.title_updated'],
    ['reports a rename that was not stored', true, 'settings.kb.notification.save_failed'],
  ])('%s', async (_name, fails, message) => {
    const entry: KnowledgeBaseEntry = {
      id: 'entry-to-rename',
      timestamp: 1,
      sourceType: 'research',
      title: 'Before',
      articles: [],
      input: minimalInput,
      report: minimalReport,
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([entry]);
    if (fails) {
      vi.mocked(databaseService.updateEntry).mockRejectedValueOnce(new Error('quota exceeded'));
    }
    const { store, result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.knowledgeBase).toHaveLength(1));

    await act(() => result.current.updateEntryTitle(entry.id, 'After'));

    expect(store.getState().ui.notification?.message).toBe(message);
    expect(result.current.knowledgeBase[0].title).toBe(fails ? 'Before' : 'After');
  });

  it('updateEntryTitle preserves original researchTopic, authorName, and journalProfile.name', async () => {
    const researchEntry: KnowledgeBaseEntry = {
      id: 'research-1',
      timestamp: 3,
      sourceType: 'research',
      title: 'Original Research Title',
      articles: [],
      input: { ...minimalInput, researchTopic: 'Original Research Question' },
      report: minimalReport,
    };
    const authorEntry: KnowledgeBaseEntry = {
      id: 'author-1',
      timestamp: 2,
      sourceType: 'author',
      title: 'Original Author Title',
      articles: [],
      input: { authorName: 'Jane Doe' },
      profile: { ...minimalAuthorProfile, name: 'Jane Doe' },
    };
    const journalEntry: KnowledgeBaseEntry = {
      id: 'journal-1',
      timestamp: 1,
      sourceType: 'journal',
      title: 'Original Journal Title',
      articles: [],
      journalProfile: { ...minimalJournalProfile, name: 'Nature Medicine' },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([
      researchEntry,
      authorEntry,
      journalEntry,
    ]);
    const { result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.knowledgeBase).toHaveLength(3));

    await act(async () => {
      await result.current.updateEntryTitle('research-1', 'Custom Research Label');
      await result.current.updateEntryTitle('author-1', 'Custom Author Label');
      await result.current.updateEntryTitle('journal-1', 'Custom Journal Label');
    });

    expect(databaseService.updateEntry).toHaveBeenCalledWith('research-1', {
      title: 'Custom Research Label',
    });
    expect(databaseService.updateEntry).toHaveBeenCalledWith('author-1', {
      title: 'Custom Author Label',
    });
    expect(databaseService.updateEntry).toHaveBeenCalledWith('journal-1', {
      title: 'Custom Journal Label',
    });

    const updatedResearch = result.current.knowledgeBase.find((e) => e.id === 'research-1');
    const updatedAuthor = result.current.knowledgeBase.find((e) => e.id === 'author-1');
    const updatedJournal = result.current.knowledgeBase.find((e) => e.id === 'journal-1');
    expect(updatedResearch?.sourceType === 'research' && updatedResearch.input.researchTopic).toBe(
      'Original Research Question',
    );
    expect(updatedAuthor?.sourceType === 'author' && updatedAuthor.input.authorName).toBe(
      'Jane Doe',
    );
    expect(updatedJournal?.sourceType === 'journal' && updatedJournal.journalProfile.name).toBe(
      'Nature Medicine',
    );
  });

  it('deleteArticles hides articles without mutating report.rankedArticles or deleting saved reports', async () => {
    const artA = {
      pmid: '111',
      title: 'Article A',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 90,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const entry: KnowledgeBaseEntry = {
      id: 'report-sole',
      timestamp: 10,
      sourceType: 'research',
      title: 'Sole Report',
      articles: [artA],
      input: minimalInput,
      report: { ...minimalReport, rankedArticles: [artA] },
    };
    vi.mocked(databaseService.getAllEntries)
      .mockResolvedValueOnce([entry])
      .mockResolvedValueOnce([{ ...entry, hiddenArticleKeys: ['111'] }]);
    const { result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.uniqueArticles).toHaveLength(1));

    await act(async () => {
      await result.current.deleteArticles(['111']);
    });

    expect(databaseService.bulkUpdateEntriesInTransaction).toHaveBeenCalledWith([
      { id: 'report-sole', changes: { hiddenArticleKeys: ['111'] } },
    ]);
    expect(databaseService.deleteEntries).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.uniqueArticles).toHaveLength(0));
    expect(result.current.knowledgeBase).toHaveLength(1);
    const saved = result.current.knowledgeBase[0];
    expect(saved.sourceType === 'research' && saved.report.rankedArticles).toEqual([artA]);
  });

  it('deleteArticles unwraps failures, notifies error, and rejects with KnowledgeBasePersistError', async () => {
    const artA = {
      pmid: '111',
      title: 'Article A',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 90,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const entry: KnowledgeBaseEntry = {
      id: 'report-fail',
      timestamp: 10,
      sourceType: 'research',
      title: 'Fail Report',
      articles: [artA],
      input: minimalInput,
      report: { ...minimalReport, rankedArticles: [artA] },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([entry]);
    vi.mocked(databaseService.bulkUpdateEntriesInTransaction).mockRejectedValueOnce(
      new Error('disk full'),
    );
    const { store, result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.uniqueArticles).toHaveLength(1));

    const caught = await captureRejection(() => result.current.deleteArticles(['111']));
    expect(caught).toBeInstanceOf(KnowledgeBasePersistError);
    await waitFor(() => {
      expect(store.getState().ui.notification?.type).toBe('error');
      expect(store.getState().ui.notification?.message).toBe(
        'settings.kb.notification.delete_failed',
      );
    });
  });

  it('updateTags after hiding an article does not overwrite report.rankedArticles', async () => {
    const artA = {
      pmid: '111',
      title: 'Hidden Article',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 90,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const artB = {
      ...artA,
      pmid: '222',
      title: 'Visible Article',
    };
    const entry: KnowledgeBaseEntry = {
      id: 'report-two',
      timestamp: 10,
      sourceType: 'research',
      title: 'Two Article Report',
      articles: [artA, artB],
      hiddenArticleKeys: ['111'],
      input: minimalInput,
      report: { ...minimalReport, rankedArticles: [artA, artB] },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([entry]);
    const { result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.uniqueArticles).toHaveLength(1));

    await act(async () => {
      await result.current.updateTags('222', ['reviewed']);
    });

    const callArg = vi.mocked(databaseService.bulkUpdateEntriesInTransaction).mock.calls[0]?.[0];
    expect(callArg).toHaveLength(1);
    expect(callArg?.[0]?.changes.articles).toHaveLength(2);
    expect('report' in (callArg?.[0]?.changes ?? {})).toBe(false);
  });

  it('getArticles preserves every report title for shared articles across reports', async () => {
    const sharedLow = {
      pmid: '555',
      title: 'Shared Study',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 60,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const sharedHigh = { ...sharedLow, relevanceScore: 95 };
    const reportOne: KnowledgeBaseEntry = {
      id: 'r1',
      timestamp: 10,
      sourceType: 'research',
      title: 'Topic Alpha',
      articles: [sharedLow],
      input: { ...minimalInput, researchTopic: 'Topic Alpha' },
      report: { ...minimalReport, rankedArticles: [sharedLow] },
    };
    const reportTwo: KnowledgeBaseEntry = {
      id: 'r2',
      timestamp: 20,
      sourceType: 'research',
      title: 'Topic Beta',
      articles: [sharedHigh],
      input: { ...minimalInput, researchTopic: 'Topic Beta' },
      report: { ...minimalReport, rankedArticles: [sharedHigh] },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([reportOne, reportTwo]);
    const { result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.knowledgeBase).toHaveLength(2));

    const articles = result.current.getArticles('research');
    expect(articles).toHaveLength(1);
    expect(articles[0].relevanceScore).toBe(95);
    expect(articles[0].sourceTitles).toEqual(expect.arrayContaining(['Topic Alpha', 'Topic Beta']));
    expect(result.current.uniqueArticles[0].sourceTitles).toEqual(
      expect.arrayContaining(['Topic Alpha', 'Topic Beta']),
    );
  });

  it('deleteArticles ignores already-hidden articles, matches equivalent legacy keys, and serializes concurrent hides', async () => {
    const artAlreadyHidden = {
      pmid: '111',
      title: 'Already Hidden',
      authors: 'A',
      journal: 'J',
      pubYear: '2026',
      summary: 'S',
      relevanceScore: 80,
      relevanceExplanation: 'R',
      keywords: [],
      isOpenAccess: true,
    };
    const artPmc = { ...artAlreadyHidden, pmid: 'pmcid:PMC999', title: 'PMC Copy' };
    const artSecond = { ...artAlreadyHidden, pmid: '222', title: 'Second Article' };
    const entry: KnowledgeBaseEntry = {
      id: 'report-multi',
      timestamp: 10,
      sourceType: 'research',
      title: 'Multi Report',
      articles: [artAlreadyHidden, artPmc, artSecond],
      hiddenArticleKeys: ['111'],
      input: minimalInput,
      report: { ...minimalReport, rankedArticles: [artAlreadyHidden, artPmc, artSecond] },
    };
    vi.mocked(databaseService.getAllEntries).mockResolvedValue([entry]);
    const { result } = await mountKnowledgeBase();
    await waitFor(() => expect(result.current.uniqueArticles).toHaveLength(2));

    // Re-hiding an already-hidden article issues no DB write.
    await act(async () => {
      await result.current.deleteArticles(['111']);
      await result.current.updateEntryTitle('missing-id', 'Ignored');
    });
    expect(databaseService.bulkUpdateEntriesInTransaction).not.toHaveBeenCalled();
    expect(databaseService.updateEntry).not.toHaveBeenCalled();

    // Concurrent deletes serialize and canonicalize legacy PMCID keys without clobbering each other.
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([
      { ...entry, hiddenArticleKeys: ['111', 'pmcid:999'] },
    ]);
    vi.mocked(databaseService.getAllEntries).mockResolvedValueOnce([
      { ...entry, hiddenArticleKeys: ['111', 'pmcid:999', '222'] },
    ]);
    await act(async () => {
      await Promise.all([
        result.current.deleteArticles(['pmcid:999']),
        result.current.deleteArticles(['222']),
      ]);
    });

    const calls = vi.mocked(databaseService.bulkUpdateEntriesInTransaction).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0]?.[0]).toEqual([
      { id: 'report-multi', changes: { hiddenArticleKeys: ['111', 'pmcid:999'] } },
    ]);
    expect(calls[1]?.[0]).toEqual([
      { id: 'report-multi', changes: { hiddenArticleKeys: ['111', 'pmcid:999', '222'] } },
    ]);
  });
});
