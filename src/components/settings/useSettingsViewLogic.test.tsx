import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSettingsViewLogic } from './useSettingsViewLogic';
import type { KnowledgeBaseEntry } from '../../types';
import type { KnowledgeBaseImportQuarantine } from '../../lib/knowledgeBaseImport';

const mockAddKnowledgeBaseEntries = vi.fn<(entries: KnowledgeBaseEntry[]) => Promise<void>>();
const mockSetNotification = vi.fn();
const mockSetIsSettingsDirty = vi.fn();
const mockUpdateSettings = vi.fn();
const mockResetSettings = vi.fn();
const mockMergeDuplicates = vi.fn();
const mockPruneByRelevance = vi.fn();
const mockDeletePreset = vi.fn();
const mockDispatch = vi.fn();
const mockT = (k: string) => k;

let currentMockSettings = {
  ai: {
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    temperature: 0.3,
    persona: '',
    language: 'en',
    forceHeuristic: false,
    researchAssistant: { authorSearchLimit: 25 },
  },
  defaults: {
    maxArticlesToScan: 50,
    topNToSynthesize: 10,
    dateRange: 'any',
    articleTypes: [],
    synthesisFocus: 'overview',
  },
  knowledgeBase: { articlesPerPage: 10 },
  appLanguage: 'en',
  autoSaveReports: true,
  enableAnimations: true,
  developerMode: false,
  notifications: { position: 'bottom-right', duration: 4000 },
  pdfExport: { includeCover: true, includeToc: true },
};
const mockSettings = currentMockSettings;
const mockKnowledgeBase: KnowledgeBaseEntry[] = [];
const mockUniqueArticles: never[] = [];
const mockPresets: never[] = [];

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    settings: currentMockSettings,
    updateSettings: mockUpdateSettings,
    resetSettings: mockResetSettings,
  }),
}));

vi.mock('../../contexts/UIContext', () => ({
  useUI: () => ({
    setNotification: mockSetNotification,
    setIsSettingsDirty: mockSetIsSettingsDirty,
  }),
}));

vi.mock('../../contexts/KnowledgeBaseContext', () => ({
  useKnowledgeBase: () => ({
    knowledgeBase: mockKnowledgeBase,
    uniqueArticles: mockUniqueArticles,
    onMergeDuplicates: mockMergeDuplicates,
    onPruneByRelevance: mockPruneByRelevance,
    addKnowledgeBaseEntries: mockAddKnowledgeBaseEntries,
  }),
}));

vi.mock('../../contexts/PresetContext', () => ({
  usePresets: () => ({
    presets: mockPresets,
    deletePreset: mockDeletePreset,
  }),
}));

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: mockT, lang: 'en' as const }),
}));

vi.mock('../../store/hooks', () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: () => 'dark',
}));

const emptyQuarantine: KnowledgeBaseImportQuarantine = {
  acceptedCount: 1,
  rejectedCount: 0,
  legacyEnvelope: false,
  trustDowngradedCount: 0,
  droppedClaims: 0,
  invalidCitations: 0,
  uncitedParagraphsRemoved: 0,
  rejected: [],
};

function makeEntry(id: string): KnowledgeBaseEntry {
  return {
    id,
    timestamp: 1,
    sourceType: 'research',
    title: `Entry ${id}`,
    articles: [],
    input: {
      researchTopic: 'test',
      dateRange: 'any',
      articleTypes: [],
      synthesisFocus: 'overview',
      maxArticlesToScan: 10,
      topNToSynthesize: 3,
    },
    report: {
      synthesis: '',
      generatedQueries: [],
      rankedArticles: [],
      aiGeneratedInsights: [],
      overallKeywords: [],
    },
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

function renderSettingsLogic() {
  return renderHook(() => useSettingsViewLogic(vi.fn(), 0, vi.fn()));
}

describe('useSettingsViewLogic KB import confirmation guards', () => {
  beforeEach(() => {
    mockAddKnowledgeBaseEntries.mockReset();
    mockSetNotification.mockReset();
  });

  it('rejects duplicate in-flight import confirmations synchronously and toggles busy state', async () => {
    const pending = deferred<void>();
    mockAddKnowledgeBaseEntries.mockImplementationOnce(() => pending.promise);
    const { result } = renderSettingsLogic();
    const entries = [makeEntry('e1')];

    act(() => {
      result.current.setModalState({ type: 'import', data: entries, quarantine: emptyQuarantine });
    });

    let firstCall!: Promise<void>;
    let secondCall!: Promise<void>;
    act(() => {
      firstCall = result.current.handleConfirmKnowledgeBaseImport(entries, emptyQuarantine);
      secondCall = result.current.handleConfirmKnowledgeBaseImport(entries, emptyQuarantine);
    });

    expect(mockAddKnowledgeBaseEntries).toHaveBeenCalledTimes(1);
    expect(result.current.isProcessing).toBe(true);

    await act(async () => {
      pending.resolve();
      await Promise.all([firstCall, secondCall]);
    });

    expect(result.current.isProcessing).toBe(false);
    expect(result.current.modalState).toBeNull();
    expect(mockSetNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'success', message: 'settings.toast.kb_imported' }),
    );
  });

  it('releases the in-flight guard on failure so the user can retry from the open modal', async () => {
    mockAddKnowledgeBaseEntries
      .mockRejectedValueOnce(new Error('quota exceeded'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderSettingsLogic();
    const entries = [makeEntry('e2')];

    act(() => {
      result.current.setModalState({ type: 'import', data: entries, quarantine: emptyQuarantine });
    });

    await act(async () => {
      await result.current.handleConfirmKnowledgeBaseImport(entries, emptyQuarantine);
    });

    expect(result.current.isProcessing).toBe(false);
    expect(result.current.modalState?.type).toBe('import');
    expect(mockSetNotification).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.handleConfirmKnowledgeBaseImport(entries, emptyQuarantine);
    });

    expect(mockAddKnowledgeBaseEntries).toHaveBeenCalledTimes(2);
    expect(result.current.modalState).toBeNull();
    expect(mockSetNotification).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
  });

  it('preserves a newer import modal when an older import settles after modal replacement', async () => {
    const firstImport = deferred<void>();
    mockAddKnowledgeBaseEntries.mockImplementationOnce(() => firstImport.promise);
    const { result } = renderSettingsLogic();
    const entriesA = [makeEntry('a')];
    const entriesB = [makeEntry('b')];

    act(() => {
      result.current.setModalState({ type: 'import', data: entriesA, quarantine: emptyQuarantine });
    });

    let callA!: Promise<void>;
    act(() => {
      callA = result.current.handleConfirmKnowledgeBaseImport(entriesA, emptyQuarantine);
    });

    act(() => {
      result.current.setModalState({ type: 'import', data: entriesB, quarantine: emptyQuarantine });
    });

    await act(async () => {
      firstImport.resolve();
      await callA;
    });

    expect(result.current.modalState).toEqual({
      type: 'import',
      data: entriesB,
      quarantine: emptyQuarantine,
    });
    expect(mockSetNotification).not.toHaveBeenCalled();
  });
});

describe('useSettingsViewLogic instant settings', () => {
  beforeEach(() => {
    currentMockSettings = mockSettings;
    mockUpdateSettings.mockReset();
    mockUpdateSettings.mockImplementation((update: (applied: typeof mockSettings) => unknown) =>
      update(currentMockSettings),
    );
  });

  it('applies a change without a save step', () => {
    const { result } = renderSettingsLogic();

    act(() => result.current.setTempSettings((s) => ({ ...s, appLanguage: 'de' })));

    expect(mockUpdateSettings.mock.results[0]?.value).toMatchObject({ appLanguage: 'de' });
    expect(result.current.isDirty).toBe(false);
  });

  it('keeps unfinished input in the form until it is discarded', () => {
    const { result } = renderSettingsLogic();

    act(() =>
      result.current.setTempSettings((s) => ({
        ...s,
        defaults: { ...s.defaults, maxArticlesToScan: 5 },
      })),
    );

    expect(mockUpdateSettings.mock.results[0]?.value).toMatchObject({
      defaults: { maxArticlesToScan: 50 },
    });
    expect(result.current.tempSettings.defaults.maxArticlesToScan).toBe(5);
    expect(result.current.isDirty).toBe(true);

    act(() => result.current.handleDiscardHeld());

    expect(result.current.tempSettings.defaults.maxArticlesToScan).toBe(50);
    expect(result.current.isDirty).toBe(false);
  });

  it('holds an unreadable cost limit until it is corrected or discarded', () => {
    const { result } = renderSettingsLogic();
    act(() => result.current.holdRunLimit('$0.50'));
    expect(result.current.isDirty).toBe(true);
    expect(result.current.heldRunLimit).toBe('$0.50');

    // Another change must not drop it.
    act(() => result.current.setTempSettings((s) => ({ ...s, appLanguage: 'de' })));
    expect(result.current.heldRunLimit).toBe('$0.50');

    act(() => result.current.holdRunLimit(undefined));
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.holdRunLimit('abc'));
    act(() => result.current.handleDiscardHeld());
    expect(result.current.heldRunLimit).toBeUndefined();
  });

  it('holds back invalid values from an imported settings file too', async () => {
    const { result } = renderSettingsLogic();
    const file = new File(
      [JSON.stringify({ theme: 'light', defaults: { maxArticlesToScan: 5000 } })],
      'settings.json',
    );

    act(() =>
      result.current.handleImportSettings({
        target: { files: [file] },
      } as unknown as React.ChangeEvent<HTMLInputElement>),
    );

    await vi.waitFor(() => expect(mockUpdateSettings).toHaveBeenCalled());
    expect(mockUpdateSettings.mock.results[0]?.value).toMatchObject({
      theme: 'light',
      defaults: { maxArticlesToScan: 50 },
    });
    await vi.waitFor(() => expect(result.current.isDirty).toBe(true));
    expect(mockSetNotification).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'settings.toast.settings_imported_partly' }),
    );
  });

  it('reports a blank imported model when a provider switch replaces it', async () => {
    const { result } = renderSettingsLogic();
    const file = new File(
      [JSON.stringify({ ai: { provider: 'anthropic', model: '' } })],
      'settings.json',
    );

    act(() =>
      result.current.handleImportSettings({
        target: { files: [file] },
      } as unknown as React.ChangeEvent<HTMLInputElement>),
    );

    await vi.waitFor(() => expect(mockSetNotification).toHaveBeenCalled());
    expect(mockSetNotification).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'settings.toast.settings_imported_partly' }),
    );
  });

  it('says when an imported model was replaced by its successor', async () => {
    const { result } = renderSettingsLogic();
    const file = new File(
      [JSON.stringify({ ai: { provider: 'anthropic', model: 'claude-sonnet-4-5' } })],
      'settings.json',
      { type: 'application/json' },
    );
    act(() => {
      result.current.handleImportSettings({
        target: { files: [file] },
      } as unknown as React.ChangeEvent<HTMLInputElement>);
    });

    await vi.waitFor(() =>
      expect(mockSetNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'settings.toast.settings_imported settings.ai.model_replaced',
        }),
      ),
    );
    expect(mockUpdateSettings.mock.results[0]?.value).toMatchObject({
      ai: { model: 'claude-sonnet-5-6' },
    });
  });

  it('preserves unfinished held input when settings update from another tab', () => {
    const { result, rerender } = renderSettingsLogic();

    act(() =>
      result.current.setTempSettings((s) => ({
        ...s,
        defaults: { ...s.defaults, maxArticlesToScan: 5 },
      })),
    );
    expect(result.current.tempSettings.defaults.maxArticlesToScan).toBe(5);
    expect(result.current.isDirty).toBe(true);

    // Simulate another tab updating appLanguage and temperature in Redux.
    currentMockSettings = {
      ...mockSettings,
      appLanguage: 'de',
      ai: { ...mockSettings.ai, temperature: 0.9 },
    };
    rerender();

    expect(result.current.tempSettings.appLanguage).toBe('de');
    expect(result.current.tempSettings.ai.temperature).toBe(0.9);
    expect(result.current.tempSettings.defaults.maxArticlesToScan).toBe(5);
    expect(result.current.isDirty).toBe(true);
  });
});
