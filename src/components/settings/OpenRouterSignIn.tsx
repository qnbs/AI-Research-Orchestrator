import React, { useEffect, useState } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useTranslation } from '../../hooks/useTranslation';
import { safeLogError } from '../../lib/safeLog';
import {
  finishOpenRouterSignIn,
  startOpenRouterSignIn,
  type SignInResult,
} from '../../services/providers/openrouterSignIn';
import { useAppDispatch } from '../../store/hooks';
import { setNotification } from '../../store/slices/uiSlice';
import { UiButton } from '../ui/UiPrimitives';
import { notifyApiKeyChanged } from './InferenceModeSettings';

const SIGNED_IN_EVENT = 'aro-openrouter-signed-in';

/** Tells an open key form that a key was stored without it. */
export function useOpenRouterSignedIn(onSignedIn: () => Promise<void>): void {
  useEffect(() => {
    const listener = () => void onSignedIn();
    window.addEventListener(SIGNED_IN_EVENT, listener);
    return () => window.removeEventListener(SIGNED_IN_EVENT, listener);
  }, [onSignedIn]);
}

const MESSAGES = {
  saved: 'openrouter.signIn.saved',
  cancelled: 'openrouter.signIn.cancelled',
  mismatch: 'openrouter.signIn.mismatch',
  failed: 'openrouter.signIn.failed',
} as const satisfies Record<Exclude<SignInResult, 'none'>, string>;

export const OpenRouterSignInButton: React.FC = () => {
  const { t } = useTranslation();
  const [isLeaving, setIsLeaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const signIn = async () => {
    setIsLeaving(true);
    setHasFailed(false);
    try {
      window.location.assign(await startOpenRouterSignIn());
    } catch (error) {
      safeLogError('OpenRouter sign-in could not start', error);
      setHasFailed(true);
    }
    // Coming back with the browser's back button can restore this page as it was.
    setIsLeaving(false);
  };
  return (
    <div className="space-y-1">
      <UiButton className="w-full" onClick={() => void signIn()} isBusy={isLeaving}>
        {t('openrouter.signIn')}
      </UiButton>
      <p className="text-xs text-text-secondary">{t('openrouter.signIn.hint')}</p>
      {hasFailed && (
        <p role="alert" className="text-sm text-danger">
          {t('openrouter.signIn.failed')}
        </p>
      )}
    </div>
  );
};

/** Finishes a sign-in when the app opens again. Renders nothing. */
export const OpenRouterSignInReturn: React.FC = () => {
  const { isSettingsLoading } = useSettings();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  useEffect(() => {
    // The message needs the stored language.
    if (isSettingsLoading) return;
    void finishOpenRouterSignIn().then((result) => {
      if (result === 'none') return;
      if (result === 'saved') {
        notifyApiKeyChanged();
        window.dispatchEvent(new Event(SIGNED_IN_EVENT));
      }
      dispatch(
        setNotification({
          id: Date.now(),
          message: t(MESSAGES[result]),
          type: result === 'saved' ? 'success' : 'error',
        }),
      );
    });
  }, [isSettingsLoading, dispatch, t]);
  return null;
};
