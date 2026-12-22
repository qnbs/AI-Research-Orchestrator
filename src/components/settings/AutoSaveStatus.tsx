import React, { useRef } from 'react';
import { useAppSelector } from '../../store/hooks';
import { useSettingsView } from './SettingsViewContext';

/** Tells whether changes are stored, and why some input is not applied yet. */
export const AutoSaveStatus: React.FC = () => {
  const { isDirty, handleDiscardHeld, t } = useSettingsView();
  const saveFailed = useAppSelector((state) => state.ui.settingsSaveFailed);
  const statusRef = useRef<HTMLParagraphElement>(null);

  // The button disappears with the held input, so focus moves to the status line.
  const discard = () => {
    handleDiscardHeld();
    statusRef.current?.focus();
  };

  let status = '';
  if (isDirty) status = t('settings.autosave.held');
  else if (!saveFailed) status = t('settings.autosave.on');

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
      {saveFailed && (
        <p role="alert" className="text-danger">
          {t('settings.autosave.failed')}
        </p>
      )}
      <p ref={statusRef} tabIndex={-1} role="status" className="text-text-secondary">
        {status}
      </p>
      {isDirty && (
        <button
          type="button"
          onClick={discard}
          className="touch-target-aa px-3 py-1.5 text-sm font-medium rounded-md text-text-primary bg-surface border border-border hover:bg-surface-hover"
        >
          {t('settings.autosave.discard')}
        </button>
      )}
    </div>
  );
};
