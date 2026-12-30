import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { useResearchSession } from './useResearchSession';
import { generateResearchReportStream } from '../services/geminiService';
import { getSettings } from '../services/databaseService';
import settingsReducer, { defaultSettings, updateSettings } from '../store/slices/settingsSlice';
import agentDebugReducer from '../store/slices/agentDebugSlice';
import uiReducer from '../store/slices/uiSlice';
import { persistenceMiddleware } from '../store/settingsPersistence';
import type { ResearchInput, Settings } from '../types';

vi.mock('../services/geminiService', () => ({
  generateResearchReportStream: vi.fn(async function* () {
    // The settings the run starts with are all these tests look at.
  }),
}));

vi.mock('../services/databaseService', () => ({
  deleteResearchCheckpoint: vi.fn().mockResolvedValue(undefined),
  saveResearchCheckpoint: vi.fn().mockResolvedValue(undefined),
  getSettings: vi.fn().mockResolvedValue(undefined),
  saveSettings: vi.fn(async (resolve: (stored: undefined) => unknown) => resolve(undefined)),
}));

const input: ResearchInput = {
  researchTopic: 'Immunotherapy',
  dateRange: 'any',
  articleTypes: [],
  synthesisFocus: 'overview',
  maxArticlesToScan: 10,
  topNToSynthesize: 3,
};

const stored = (ai: Partial<Settings['ai']>): Settings => ({
  ...defaultSettings,
  ai: { ...defaultSettings.ai, ...ai },
});

function renderSession() {
  const store = configureStore({
    reducer: { agentDebug: agentDebugReducer, settings: settingsReducer, ui: uiReducer },
    middleware: (getDefault) => getDefault().concat(persistenceMiddleware),
  });
  const { result } = renderHook(
    () =>
      useResearchSession({
        aiSettings: defaultSettings.ai,
        autoSaveReports: false,
        setCurrentView: vi.fn(),
        saveReport: vi.fn(),
        setNotification: vi.fn(),
        t: (key) => key,
        haptic: vi.fn(),
        updateTags: vi.fn(),
        onCheckpointsChanged: vi.fn(),
      }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <Provider store={store}>{children}</Provider>
      ),
    },
  );
  return { store, result };
}

/** Holds back the next read of the stored settings until the test releases it. */
function holdNextRead(): (settings: Settings) => void {
  let release!: (settings: Settings) => void;
  vi.mocked(getSettings).mockImplementationOnce(
    () => new Promise((resolve) => (release = resolve)),
  );
  return (settings) => release(settings);
}

describe('settings a research run starts with', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses rules another tab has stored, even without a message from it', async () => {
    const saved = { provider: 'openrouter', model: 'vendor/model:free', temperature: 0.8 } as const;
    vi.mocked(getSettings).mockResolvedValueOnce(stored(saved));
    const { result } = renderSession();

    await act(() => result.current.handleFormSubmit(input));

    expect(generateResearchReportStream).toHaveBeenCalledWith(
      input,
      expect.objectContaining(saved),
      expect.any(AbortSignal),
    );
  });

  it('keeps an edit made while the stored settings are being read', async () => {
    const release = holdNextRead();
    const { store, result } = renderSession();

    await act(async () => {
      const run = result.current.handleFormSubmit(input);
      await vi.waitFor(() => expect(getSettings).toHaveBeenCalled());
      store.dispatch(updateSettings({ ai: { ...defaultSettings.ai, temperature: 0.6 } }));
      release(stored({ enableTldr: false }));
      await run;
    });

    expect(generateResearchReportStream).toHaveBeenCalledWith(
      input,
      expect.objectContaining({ temperature: 0.6, enableTldr: false }),
      expect.any(AbortSignal),
    );
  });

  it('starts no request when the run is cancelled during the read', async () => {
    const release = holdNextRead();
    const { result } = renderSession();

    await act(async () => {
      const run = result.current.handleFormSubmit(input);
      await vi.waitFor(() => expect(getSettings).toHaveBeenCalled());
      result.current.handleCancelResearch();
      release(stored({}));
      await run;
    });

    expect(generateResearchReportStream).not.toHaveBeenCalled();
    expect(result.current.reportStatus).toBe('idle');
  });
});
