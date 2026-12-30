import {
  createSlice,
  createAsyncThunk,
  createEntityAdapter,
  createSelector,
  PayloadAction,
} from '@reduxjs/toolkit';
import type {
  KnowledgeBaseEntry,
  AggregatedArticle,
  KnowledgeBaseFilter,
  ResearchEntry,
} from '../../types';
import {
  getAllEntries,
  addEntry,
  bulkAddEntries,
  deleteEntries,
  clearAllEntries,
  updateEntry,
  bulkUpdateEntriesInTransaction,
} from '../../services/databaseService';
import { comparableScore } from '../../lib/relevanceScore';
import { aggregateArticle } from '../../lib/aggregateArticle';
import { sanitizeKnowledgeBaseEntryForImport } from '../../lib/knowledgeBaseImport';
import { canonicalArticleKey, resolveArticleId } from '../../lib/sourceIdentifier';
import type { RootState } from '../store';

// --- Adapter for Normalized State ---
// This optimizes performance by storing articles in a lookup table { ids: [], entities: {} }
const entriesAdapter = createEntityAdapter({
  selectId: (entry: KnowledgeBaseEntry) => entry.id,
  sortComparer: (a: KnowledgeBaseEntry, b: KnowledgeBaseEntry) => b.timestamp - a.timestamp,
});

// --- Async Thunks (Side Effects & DB Interactions) ---

export const fetchKnowledgeBase = createAsyncThunk('knowledgeBase/fetchAll', async () => {
  const response = await getAllEntries();
  return response;
});

export const addKbEntry = createAsyncThunk(
  'knowledgeBase/addEntry',
  async (entry: KnowledgeBaseEntry) => {
    await addEntry(entry);
    return entry;
  },
);

export const importKbEntries = createAsyncThunk(
  'knowledgeBase/importEntries',
  async (entries: KnowledgeBaseEntry[]) => {
    const sanitized = entries.map((entry) => sanitizeKnowledgeBaseEntryForImport(entry).entry);
    await bulkAddEntries(sanitized);
    return sanitized;
  },
);

export const deleteKbEntries = createAsyncThunk(
  'knowledgeBase/deleteEntries',
  async (ids: string[]) => {
    await deleteEntries(ids);
    return ids;
  },
);

export const clearKb = createAsyncThunk('knowledgeBase/clearAll', async () => {
  await clearAllEntries();
});

export const updateKbEntry = createAsyncThunk(
  'knowledgeBase/updateEntry',
  async ({ id, changes }: { id: string; changes: Partial<KnowledgeBaseEntry> }) => {
    await updateEntry(id, changes);
    return { id, changes };
  },
);

export const bulkUpdateKbEntries = createAsyncThunk(
  'knowledgeBase/bulkUpdateEntries',
  async (updates: Array<{ id: string; changes: Partial<KnowledgeBaseEntry> }>) => {
    await bulkUpdateEntriesInTransaction(updates);
    return updates;
  },
);

// --- State Definition ---

interface KnowledgeBaseState {
  isLoading: boolean;
  error: string | null;
  // Filter state is managed in Redux now for persistence and global access
  filter: KnowledgeBaseFilter;
  // Selection state
  selectedPmids: string[];
}

const initialState = entriesAdapter.getInitialState<KnowledgeBaseState>({
  isLoading: false,
  error: null,
  filter: {
    searchTerm: '',
    selectedTopics: [],
    selectedTags: [],
    selectedArticleTypes: [],
    selectedJournals: [],
    showOpenAccessOnly: false,
  },
  selectedPmids: [],
});

// --- Slice ---

export const knowledgeBaseSlice = createSlice({
  name: 'knowledgeBase',
  initialState,
  reducers: {
    setFilter: (state, action: PayloadAction<Partial<KnowledgeBaseFilter>>) => {
      state.filter = { ...state.filter, ...action.payload };
    },
    setSelectedPmids: (state, action: PayloadAction<string[]>) => {
      state.selectedPmids = action.payload;
    },
    clearSelection: (state) => {
      state.selectedPmids = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchKnowledgeBase.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchKnowledgeBase.fulfilled, (state, action) => {
        state.isLoading = false;
        entriesAdapter.setAll(state, action.payload);
      })
      .addCase(fetchKnowledgeBase.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Failed to load knowledge base';
      })
      .addCase(addKbEntry.fulfilled, (state, action) => {
        entriesAdapter.addOne(state, action.payload);
      })
      .addCase(importKbEntries.fulfilled, (state, action) => {
        entriesAdapter.addMany(state, action.payload);
      })
      .addCase(deleteKbEntries.fulfilled, (state, action) => {
        const deletedPmids = new Set(
          action.payload.flatMap((id) =>
            (state.entities[id]?.articles ?? []).map((article) => article.pmid),
          ),
        );
        entriesAdapter.removeMany(state, action.payload);
        state.selectedPmids = state.selectedPmids.filter((pmid) => !deletedPmids.has(pmid));
      })
      .addCase(clearKb.fulfilled, (state) => {
        entriesAdapter.removeAll(state);
      })
      .addCase(updateKbEntry.fulfilled, (state, action) => {
        entriesAdapter.updateOne(state, action.payload);
      })
      .addCase(bulkUpdateKbEntries.fulfilled, (state, action) => {
        entriesAdapter.updateMany(state, action.payload);
      });
  },
});

export const { setFilter, setSelectedPmids, clearSelection } = knowledgeBaseSlice.actions;

// --- Selectors (Memoized with Reselect) ---

export const { selectAll: selectAllEntries, selectById: selectEntryById } =
  entriesAdapter.getSelectors((state: RootState) => state.knowledgeBase);

// Derived Selector: Flatten all unique articles from all entries
export const selectUniqueArticles = createSelector([selectAllEntries], (entries) => {
  const articleMap = new Map<string, AggregatedArticle>();
  entries.forEach((entry) => {
    entry.articles.forEach((article) => {
      const key = canonicalArticleKey(resolveArticleId(article));
      const existing = articleMap.get(key);
      // Keep the one with highest relevance
      if (!existing || comparableScore(article) > comparableScore(existing)) {
        articleMap.set(key, aggregateArticle(article, entry));
      }
    });
  });
  return Array.from(articleMap.values());
});

// Complex Filter Selector
export const selectFilteredArticles = createSelector(
  [selectUniqueArticles, (state: RootState) => state.knowledgeBase.filter],
  (articles, filter) => {
    let result = articles;

    if (filter.searchTerm) {
      const term = filter.searchTerm.toLowerCase();
      result = result.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          a.authors.toLowerCase().includes(term) ||
          a.summary.toLowerCase().includes(term),
      );
    }
    if (filter.selectedTopics.length > 0)
      result = result.filter((a) => filter.selectedTopics.includes(a.sourceTitle));
    if (filter.selectedTags.length > 0)
      result = result.filter((a) =>
        filter.selectedTags.some((t) => (a.customTags || []).includes(t)),
      );
    if (filter.selectedArticleTypes.length > 0)
      result = result.filter(
        (a) => a.articleType && filter.selectedArticleTypes.includes(a.articleType),
      );
    if (filter.selectedJournals.length > 0)
      result = result.filter((a) => filter.selectedJournals.includes(a.journal));
    if (filter.showOpenAccessOnly) result = result.filter((a) => a.isOpenAccess);

    return result;
  },
);

export const selectRecentResearchEntries = createSelector(
  [selectAllEntries],
  (entries) => entries.filter((e): e is ResearchEntry => e.sourceType === 'research').slice(0, 5), // Get top 5
);

export default knowledgeBaseSlice.reducer;
