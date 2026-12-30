import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { toAppError } from '../../lib/errors';
import {
  loadOpenRouterAccount,
  type OpenRouterAccount,
} from '../../services/providers/openrouterAccount';
import { UiButton } from '../ui/UiPrimitives';
import type { StoredKey } from './useModelList';

type State =
  | { status: 'idle' | 'loading' }
  | { status: 'loaded'; account: OpenRouterAccount }
  | { status: 'failed'; message: string };

const usd = (amount: number): string => `$${amount.toFixed(amount < 1 ? 4 : 2)}`;

const AccountFacts: React.FC<{ account: OpenRouterAccount }> = ({ account }) => {
  const { t } = useTranslation();
  const { freeRequests, limitRemaining, usage } = account;
  return (
    <ul className="space-y-1">
      <li className="font-semibold text-success">{t('openrouter.account.ok')}</li>
      {freeRequests && <li>{t('openrouter.account.free', { ...freeRequests })}</li>}
      {limitRemaining !== undefined && (
        <li>
          {limitRemaining === null
            ? t('openrouter.account.noLimit')
            : t('openrouter.account.left', { amount: usd(limitRemaining) })}
        </li>
      )}
      {usage !== undefined && <li>{t('openrouter.account.used', { amount: usd(usage) })}</li>}
    </ul>
  );
};

/** The state of the last check, and the way to start one. */
function useAccountCheck(storedKey: StoredKey | null): [State, () => Promise<void>] {
  const { t } = useTranslation();
  const [result, setResult] = useState<{ state: State; key: StoredKey | null }>({
    state: { status: 'idle' },
    key: storedKey,
  });
  // An answer belongs to exactly the key it was asked with.
  const state: State = result.key === storedKey ? result.state : { status: 'idle' };
  const setState = (next: State) => setResult({ state: next, key: storedKey });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), [storedKey]);

  const check = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState({ status: 'loading' });
    try {
      const account = await loadOpenRouterAccount(controller.signal);
      if (!controller.signal.aborted) setState({ status: 'loaded', account });
    } catch (error) {
      if (controller.signal.aborted) return;
      const problem = toAppError(error, 'openrouter');
      const isKeyMissing = problem.code === 'NO_API_KEY';
      const message = isKeyMissing ? t('openrouter.account.noKey') : problem.toUserMessage();
      setState({ status: 'failed', message });
    }
  };
  return [state, check];
}

/** Tests the key and shows its limits. Uses none of the free requests. */
export const OpenRouterAccountPanel: React.FC<{ storedKey: StoredKey | null }> = ({
  storedKey,
}) => {
  const { t } = useTranslation();
  const [state, check] = useAccountCheck(storedKey);
  return (
    <div className="space-y-2">
      <UiButton
        variant="secondary"
        onClick={() => void check()}
        isBusy={state.status === 'loading'}
      >
        {t('openrouter.account.check')}
      </UiButton>
      <div role="status" className="text-sm text-text-secondary">
        {state.status === 'loaded' && <AccountFacts account={state.account} />}
        {state.status === 'failed' && <p className="text-danger">{state.message}</p>}
      </div>
    </div>
  );
};
