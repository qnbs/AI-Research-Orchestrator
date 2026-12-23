import React from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { XIcon } from './icons/XIcon';
import { useTranslation } from '../hooks/useTranslation';
import { UiButton, UiIconButton } from './ui/UiPrimitives';

interface ConfirmationModalProps {
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  message: React.ReactNode;
  confirmText: string;
  isConfirming?: boolean;
  /** `danger` for destructive actions, `accent` for all others. */
  tone?: 'danger' | 'accent';
}

const CONFIRM_TONE = {
  danger: { title: 'text-danger', button: 'danger' },
  accent: { title: 'text-brand-accent', button: 'primary' },
} as const;

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  onConfirm,
  onCancel,
  title,
  message,
  confirmText,
  isConfirming = false,
  tone = 'danger',
}) => {
  const modalRef = useFocusTrap<HTMLDivElement>(true, {
    onEscape: onCancel,
    lockScroll: true,
  });
  const { t } = useTranslation();

  return (
    <div
      className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center animate-fadeIn"
      style={{ animationDuration: '150ms' }}
    >
      <div
        ref={modalRef}
        className="bg-surface rounded-lg border border-border shadow-2xl w-full max-w-md m-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmation-modal-title"
      >
        <div className="p-4 flex justify-between items-center border-b border-border">
          <h3
            id="confirmation-modal-title"
            className={`text-lg font-bold ${CONFIRM_TONE[tone].title}`}
          >
            {title}
          </h3>
          <UiIconButton onClick={onCancel} label={t('common.close')}>
            <XIcon className="h-5 w-5" />
          </UiIconButton>
        </div>
        <div className="p-6 text-text-secondary">{message}</div>
        <div className="p-4 bg-background/50 rounded-b-lg flex justify-end space-x-3">
          <UiButton onClick={onCancel} variant="secondary">
            {t('common.cancel')}
          </UiButton>
          <UiButton onClick={onConfirm} isBusy={isConfirming} variant={CONFIRM_TONE[tone].button}>
            {confirmText}
          </UiButton>
        </div>
      </div>
    </div>
  );
};
