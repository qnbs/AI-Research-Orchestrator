import React, { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { ExclamationTriangleIcon } from '../icons/ExclamationTriangleIcon';
import { EyeIcon } from '../icons/EyeIcon';
import { EyeSlashIcon } from '../icons/EyeSlashIcon';
import { ShieldCheckIcon } from '../icons/ShieldCheckIcon';

/** What the last change of a key led to; at most one of the two is set. */
export interface KeyResult {
  error?: string;
  success?: string;
}

export const ExternalLink: React.FC<{ href: string; children: React.ReactNode }> = ({
  href,
  children,
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="text-brand-accent hover:underline"
  >
    {children}
  </a>
);

interface SecretInputProps {
  id: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  /** Labels of the button that shows and hides the value. */
  labels: { show: string; hide: string };
  isShown: boolean;
  onToggle: () => void;
}

/** A field for a key, hidden until the user asks to see it. */
export const SecretInput: React.FC<SecretInputProps> = ({
  id,
  value,
  placeholder,
  onChange,
  labels,
  isShown,
  onToggle,
}) => (
  <div className="relative">
    <input
      id={id}
      type={isShown ? 'text' : 'password'}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="w-full bg-input-bg border border-border rounded-lg px-4 py-3 pr-20 text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-brand-accent focus:border-transparent font-mono"
      autoComplete="off"
      spellCheck={false}
    />
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-text-secondary hover:text-text-primary transition-colors"
      aria-label={isShown ? labels.hide : labels.show}
    >
      {isShown ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
    </button>
  </div>
);

export const KeyMessages: React.FC<{ result: KeyResult }> = ({ result: { error, success } }) => (
  <>
    {error && (
      <p className="text-sm text-danger flex items-center gap-2">
        <ExclamationTriangleIcon className="h-4 w-4" />
        {error}
      </p>
    )}
    {success && (
      <p className="text-sm text-success flex items-center gap-2">
        <ShieldCheckIcon className="h-4 w-4" />
        {success}
      </p>
    )}
  </>
);

interface KeyButtonsProps {
  saveLabel: string;
  isSaving: boolean;
  canSave?: boolean;
  hasStoredKey: boolean;
  onSave: () => void;
  onRemove: () => void;
}

export const KeyButtons: React.FC<KeyButtonsProps> = ({
  saveLabel,
  isSaving,
  canSave = true,
  hasStoredKey,
  onSave,
  onRemove,
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-3">
      <button
        onClick={onSave}
        disabled={isSaving || !canSave}
        className="flex-1 px-4 py-2.5 bg-brand-accent text-brand-text-on-accent font-medium rounded-lg hover:bg-brand-accent/90 focus:outline-none focus:ring-2 focus:ring-brand-accent focus:ring-offset-2 focus:ring-offset-background disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      >
        {isSaving ? t('apikey.saving') : saveLabel}
      </button>
      {hasStoredKey && (
        <button
          onClick={onRemove}
          disabled={isSaving}
          className="px-4 py-2.5 bg-danger/10 text-danger border border-danger/30 font-medium rounded-lg hover:bg-danger/20 focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2 focus:ring-offset-background disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {t('apikey.remove')}
        </button>
      )}
    </div>
  );
};

/** Whether the user wants to see the key, and the way to change it. */
export function useShown(): [boolean, () => void, (isShown: boolean) => void] {
  const [isShown, setIsShown] = useState(false);
  return [isShown, () => setIsShown((shown) => !shown), setIsShown];
}
