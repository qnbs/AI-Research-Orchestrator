import React from 'react';
import { useAppSelector } from '../../store/hooks';
import { useSettingsView } from './SettingsViewContext';

/** Tells whether changes are stored, and why some input is not applied yet. */
export const AutoSaveStatus: React.FC = () => {
  const { isDirty, handleDiscardHeld, t } = useSettingsView();
  const saveFailed = useAppSelector((state) => state.ui.settingsSaveFailed);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
      {saveFailed ? (
        <p role="alert" className="text-red-400">
          {t('settings.autosave.failed')}
        </p>
      ) : (
        <p role="status" className="text-text-secondary">
          {t(isDirty ? 'settings.autosave.held' : 'settings.autosave.on')}
        </p>
      )}
      {isDirty && (
        <button
          type="button"
          onClick={handleDiscardHeld}
          className="px-3 py-1.5 text-sm font-medium rounded-md text-text-primary bg-surface border border-border hover:bg-surface-hover"
        >
          {t('settings.autosave.discard')}
        </button>
      )}
    </div>
  );
};
