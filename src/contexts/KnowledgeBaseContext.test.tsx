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
});
