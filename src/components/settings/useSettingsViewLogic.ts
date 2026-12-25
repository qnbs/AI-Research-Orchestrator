import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { usePresets } from '../../contexts/PresetContext';
import { useKnowledgeBase } from '../../contexts/KnowledgeBaseContext';
import { useUI } from '../../contexts/UIContext';
import { Settings, Preset, KnowledgeBaseEntry, CSV_EXPORT_COLUMNS } from '../../types';
import { db } from '../../services/databaseService';
import { useTranslation } from '../../hooks/useTranslation';
import { exportHistoryToJson, exportKnowledgeBaseToJson } from '../../services/exportService';
import { exportErrorUserMessage } from '../../lib/exportSafety';
import {
  parseAndSanitizeKnowledgeBaseImport,
  type KnowledgeBaseImportQuarantine,
} from '../../lib/knowledgeBaseImport';
import { safeLogError } from '../../lib/safeLog';
import { countResearchPruneCandidates } from '../../lib/knowledgeBaseDedup';
import { normalizeAiSettingsAfterImport } from '../../lib/settingsImport';
import { successorOfRetiredModel } from '../../services/providers/modelCatalog';
import { deriveSettingsErrors } from './deriveSettingsErrors';
import { splitHeldSettings, withHeldSettings, type HeldSettings } from './settingsCommit';

const isObject = (item: unknown): item is Record<string, unknown> => {
  return item !== null && typeof item === 'object' && !Array.isArray(item);
};

export const deepMerge = <T extends object>(target: T, source: Partial<T>): T => {
  const output = { ...target } as T;
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach((key) => {
      const sourceValue = (source as Record<string, unknown>)[key];
      const targetValue = (target as Record<string, unknown>)[key];
      if (isObject(sourceValue) && isObject(targetValue)) {
        (output as Record<string, unknown>)[key] = deepMerge(
          targetValue as object,
          sourceValue as object,
        );
      } else if (sourceValue !== undefined) {
        (output as Record<string, unknown>)[key] = sourceValue;
      }
    });
  }
  return output;
};

export type SettingsTab = 'general' | 'ai' | 'knowledgeBase' | 'export' | 'data';

export const useSettingsViewLogic = (
  onClearKnowledgeBase: () => void,
  resetToken: number,
  onNavigateToHelpTab: (tab: 'about' | 'faq') => void,
) => {
  const { settings, updateSettings, resetSettings } = useSettings();
  const {
    knowledgeBase,
    uniqueArticles,
    onMergeDuplicates,
    addKnowledgeBaseEntries,
    onPruneByRelevance,
  } = useKnowledgeBase();
  const {
    setNotification,
    setIsSettingsDirty,
    installPromptEvent,
    setInstallPromptEvent,
    isPwaInstalled,
  } = useUI();
  const { presets, removePreset } = usePresets();
  const { t } = useTranslation();

  const [held, setHeld] = useState<HeldSettings>({});
  const heldRef = useRef<HeldSettings>(held);
  const tempSettings = useMemo(() => withHeldSettings(settings, held), [settings, held]);
  const storeHeld = useCallback((next: HeldSettings) => {
    heldRef.current = next;
    setHeld(next);
  }, []);
  const handleDiscardHeld = useCallback(() => storeHeld({}), [storeHeld]);
  /** Keeps an unreadable cost limit in the form; `undefined` when it is readable again. */
  const holdRunLimit = useCallback(
    (runLimit: string | undefined) => {
      const { runLimit: _previous, ...others } = heldRef.current;
      storeHeld(runLimit === undefined ? others : { ...others, runLimit });
    },
    [storeHeld],
  );
  /** Applies a change at once; unfinished or unapproved values stay in the form only. */
  const setTempSettings = useCallback(
    (change: React.SetStateAction<Settings>) => {
      updateSettings((applied) => {
        const shown = withHeldSettings(applied, heldRef.current);
        const next = typeof change === 'function' ? change(shown) : change;
        const result = splitHeldSettings(next, applied);
        // The text of the cost limit is no setting, so the split does not know it.
        const { runLimit } = heldRef.current;
        storeHeld({ ...result.held, ...(runLimit === undefined ? {} : { runLimit }) });
        return result.apply;
      });
    },
    [updateSettings, storeHeld],
  );
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  type ModalState =
    | { type: 'clear' | 'reset' | 'prune' | 'merge' | 'confirmModelChange' }
    | { type: 'import'; data: KnowledgeBaseEntry[]; quarantine: KnowledgeBaseImportQuarantine }
    | { type: 'deletePreset'; data: Preset };
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [pruneScore, setPruneScore] = useState(20);
  const [storageUsage, setStorageUsage] = useState({
    totalMB: '0.00',
    quotaMB: '5.00',
    percentage: '0',
  });
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const settingsFileInputRef = useRef<HTMLInputElement>(null);
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const isMounted = useRef(true);
  const importAttemptRef = useRef(0);
  const isImportingRef = useRef(false);
  const activeImportEntriesRef = useRef<KnowledgeBaseEntry[] | null>(null);

  useEffect(() => {
    activeImportEntriesRef.current = modalState?.type === 'import' ? modalState.data : null;
  }, [modalState]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    const calculateUsage = async () => {
      if (navigator.storage?.estimate) {
        const { usage, quota } = await navigator.storage.estimate();
        if (usage && quota && isMounted.current) {
          const totalMB = (usage / (1024 * 1024)).toFixed(2);
          const quotaMB = (quota / (1024 * 1024)).toFixed(2);
          const percentage = Math.min(100, (usage / quota) * 100).toFixed(1);
          setStorageUsage({ totalMB, quotaMB, percentage });
          return;
        }
      }
      // Fallback for browsers without StorageManager API
      const kbSize = (await db.knowledgeBaseEntries.count()) * 2048; // Estimate 2KB per entry
      const totalBytes = kbSize;
      const assumedQuotaBytes = 5 * 1024 * 1024;
      const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);
      const quotaMB = (assumedQuotaBytes / (1024 * 1024)).toFixed(2);
      const percentage = Math.min(100, (totalBytes / assumedQuotaBytes) * 100).toFixed(1);
      if (isMounted.current) {
        setStorageUsage({ totalMB, quotaMB, percentage });
      }
    };
    calculateUsage();
  }, [knowledgeBase, presets]);

  const articlesToPruneCount = useMemo(() => {
    if (!knowledgeBase) return 0;
    return countResearchPruneCandidates(knowledgeBase, pruneScore);
  }, [pruneScore, knowledgeBase]);

  const isDirty = Object.keys(held).length > 0;

  useEffect(() => {
    setIsSettingsDirty(isDirty);
  }, [isDirty, setIsSettingsDirty]);

  useEffect(() => {
    if (resetToken > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- drops unapplied input when the user explicitly discards changes (resetToken bump).
      handleDiscardHeld();
    }
  }, [resetToken, handleDiscardHeld]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  // Purely derived from tempSettings - no need for its own state/effect.
  const errors = deriveSettingsErrors(tempSettings, t);

  const handleExportHistory = useCallback(() => {
    if (knowledgeBase.length === 0) {
      setNotification({
        id: Date.now(),
        message: t('settings.toast.history_empty'),
        type: 'error',
      });
      return;
    }
    try {
      exportHistoryToJson(knowledgeBase);
      setNotification({
        id: Date.now(),
        message: t('settings.toast.history_exported'),
        type: 'success',
      });
    } catch (error) {
      setNotification({
        id: Date.now(),
        message: t('kb.export.failed', { error: exportErrorUserMessage(error) }),
        type: 'error',
      });
    }
  }, [knowledgeBase, setNotification, t]);

  const handleExportKnowledgeBase = useCallback(() => {
    if (uniqueArticles.length === 0) {
      setNotification({
        id: Date.now(),
        message: t('settings.toast.kb_empty'),
        type: 'error',
      });
      return;
    }
    try {
      exportKnowledgeBaseToJson(uniqueArticles);
      setNotification({
        id: Date.now(),
        message: t('settings.toast.kb_exported'),
        type: 'success',
      });
    } catch (error) {
      setNotification({
        id: Date.now(),
        message: t('kb.export.failed', { error: exportErrorUserMessage(error) }),
        type: 'error',
      });
    }
  }, [uniqueArticles, setNotification, t]);

  const handleImport = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const importedData = JSON.parse(event.target?.result as string);
          const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport(importedData);

          if (accepted.length > 0) {
            importAttemptRef.current += 1;
            setModalState({ type: 'import', data: accepted, quarantine });
          } else {
            setNotification({
              id: Date.now(),
              message: t('settings.toast.import_invalid_kb'),
              type: 'error',
            });
          }
        } catch (error) {
          safeLogError('Knowledge Base import failed:', error);
          setNotification({
            id: Date.now(),
            message: t('settings.toast.import_failed'),
            type: 'error',
          });
        } finally {
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsText(file);
    },
    [setNotification, t],
  );

  const handleExportSettings = useCallback(() => {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(settings))}`;
    const link = document.createElement('a');
    link.href = jsonString;
    const date = new Date().toISOString().split('T')[0];
    link.download = `ai_research_orchestration_settings_${date}.json`;
    link.click();
    setNotification({
      id: Date.now(),
      message: t('settings.toast.settings_exported'),
      type: 'success',
    });
  }, [settings, setNotification, t]);

  const handleConfirmImportSettings = useCallback(
    (importedSettings: Partial<Settings>) => {
      const newSettings = deepMerge(settings, importedSettings);
      if (importedSettings.ai) {
        newSettings.ai = normalizeAiSettingsAfterImport(
          newSettings.ai,
          importedSettings.ai,
          settings.ai,
        );
      }
      // Imported values pass the same gate as typed ones.
      setTempSettings(newSettings);
      // A blank model is not applied even where a provider switch supplies the default.
      const blankModel = importedSettings.ai?.model?.toString().trim() === '';
      const partly = blankModel || Object.keys(heldRef.current).length > 0;
      const importedModel = importedSettings.ai?.model?.toString().trim() ?? '';
      const isReplaced =
        successorOfRetiredModel(importedModel) !== undefined &&
        newSettings.ai.model === successorOfRetiredModel(importedModel);
      const result = t(
        partly ? 'settings.toast.settings_imported_partly' : 'settings.toast.settings_imported',
      );
      setNotification({
        id: Date.now(),
        message: isReplaced
          ? `${result} ${t('settings.ai.model_replaced', { old: importedModel, new: newSettings.ai.model })}`
          : result,
        type: partly ? 'error' : 'success',
      });
    },
    [settings, setTempSettings, setNotification, t],
  );

  const handleImportSettings = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const importedSettings: Partial<Settings> = JSON.parse(event.target?.result as string);
          if (
            !isObject(importedSettings) ||
            (!('theme' in importedSettings) && !('ai' in importedSettings))
          ) {
            setNotification({
              id: Date.now(),
              message: t('settings.toast.import_invalid_settings'),
              type: 'error',
            });
            return;
          }
          handleConfirmImportSettings(importedSettings);
        } catch (error) {
          safeLogError('Settings import failed:', error);
          setNotification({
            id: Date.now(),
            message: t('settings.toast.import_failed'),
            type: 'error',
          });
        } finally {
          if (settingsFileInputRef.current) settingsFileInputRef.current.value = '';
        }
      };
      reader.readAsText(file);
    },
    [handleConfirmImportSettings, setNotification, t],
  );

  const handlePrune = useCallback(async () => {
    setIsProcessing(true);
    try {
      await onPruneByRelevance(pruneScore);
    } finally {
      if (isMounted.current) {
        setIsProcessing(false);
        setModalState(null);
      }
    }
  }, [onPruneByRelevance, pruneScore]);

  const handleConfirmKnowledgeBaseImport = useCallback(
    async (entries: KnowledgeBaseEntry[], quarantine: KnowledgeBaseImportQuarantine) => {
      if (isImportingRef.current) return;
      isImportingRef.current = true;
      const attemptId = ++importAttemptRef.current;
      setIsProcessing(true);
      try {
        await addKnowledgeBaseEntries(entries);
      } catch {
        return;
      } finally {
        isImportingRef.current = false;
        if (isMounted.current) {
          setIsProcessing(false);
        }
      }
      if (
        !isMounted.current ||
        importAttemptRef.current !== attemptId ||
        activeImportEntriesRef.current !== entries
      ) {
        return;
      }
      setModalState((current) =>
        current?.type === 'import' && current.data === entries ? null : current,
      );
      let message = t('settings.toast.kb_imported', { count: entries.length });
      if (quarantine.trustDowngradedCount > 0) {
        message += ` ${t('settings.toast.import_trust_downgraded', {
          count: quarantine.trustDowngradedCount,
        })}`;
      }
      setNotification({ id: Date.now(), message, type: 'success' });
    },
    [addKnowledgeBaseEntries, setNotification, t],
  );

  const handleMergeDuplicates = useCallback(async () => {
    setIsProcessing(true);
    try {
      await onMergeDuplicates();
    } finally {
      if (isMounted.current) {
        setIsProcessing(false);
        setModalState(null);
      }
    }
  }, [onMergeDuplicates]);

  const handleResetAllSettings = useCallback(() => {
    resetSettings();
    handleDiscardHeld();
    setNotification({
      id: Date.now(),
      message: t('settings.toast.reset'),
      type: 'success',
    });
    setModalState(null);
  }, [resetSettings, handleDiscardHeld, setNotification, t]);

  const handleDeletePreset = useCallback(
    async (preset: Preset) => {
      await removePreset(preset.id);
      setModalState(null);
      setNotification({
        id: Date.now(),
        message: t('settings.toast.preset_deleted', { name: preset.name }),
        type: 'success',
      });
    },
    [removePreset, setNotification, t],
  );

  const handleInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  }, [installPromptEvent, setInstallPromptEvent]);

  const handleSelectAllCsvColumns = useCallback(() => {
    setTempSettings((s) => ({
      ...s,
      export: { ...s.export, csv: { ...s.export.csv, columns: [...CSV_EXPORT_COLUMNS] } },
    }));
  }, [setTempSettings]);

  const handleDeselectAllCsvColumns = useCallback(() => {
    setTempSettings((s) => ({
      ...s,
      export: { ...s.export, csv: { ...s.export.csv, columns: [] } },
    }));
  }, [setTempSettings]);

  return {
    settings,
    tempSettings,
    setTempSettings,
    activeTab,
    setActiveTab,
    modalState,
    setModalState,
    pruneScore,
    setPruneScore,
    errors,
    storageUsage,
    isProcessing,
    fileInputRef,
    settingsFileInputRef,
    tabsRef,
    isDirty,
    heldRunLimit: held.runLimit,
    holdRunLimit,
    isPwaInstalled,
    installPromptEvent,
    handleDiscardHeld,
    handleExportHistory,
    handleExportKnowledgeBase,
    handleImport,
    handleConfirmKnowledgeBaseImport,
    handleExportSettings,
    handleImportSettings,
    handlePrune,
    handleMergeDuplicates,
    handleResetAllSettings,
    handleDeletePreset,
    handleInstallPwa,
    handleSelectAllCsvColumns,
    handleDeselectAllCsvColumns,
    onClearKnowledgeBase,
    onNavigateToHelpTab,
    addKnowledgeBaseEntries,
    articlesToPruneCount,
    knowledgeBase,
    uniqueArticles,
    presets,
    t,
  };
};
