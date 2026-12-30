import React, { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { openRouterSettings, type OpenRouterSettings } from '../../lib/openRouterPolicy';
import { ConfirmationModal } from '../ConfirmationModal';
import { Toggle } from '../Toggle';
import { settingsInputClass } from './settingsInputClass';
import { useSettingsView } from './SettingsViewContext';

/** Plain decimal amounts only: `Number` would also accept "0x10", "1e3" or "Infinity". */
const AMOUNT = /^(\d+[.,]?\d*|[.,]\d+)$/;

const parseLimit = (text: string): number | null => {
  const amount = text.trim();
  if (amount === '') return null;
  return AMOUNT.test(amount) ? Number(amount.replace(',', '.')) : Number.NaN;
};

const isAmount = (limit: number | null): boolean =>
  limit === null || (limit >= 0 && Number.isFinite(limit));

const RunLimit: React.FC<{ value: number | null; onChange: (value: number | null) => void }> = ({
  value,
  onChange,
}) => {
  const { heldRunLimit, holdRunLimit } = useSettingsView();
  const { t } = useTranslation();
  // Keeps the spelling of the user, such as "0." or "0,50", while it means the applied value.
  const [typed, setTyped] = useState('');
  const applied = parseLimit(typed) === value ? typed : String(value ?? '');
  const isInvalid = heldRunLimit !== undefined;
  const change = (text: string) => {
    setTyped(text);
    const limit = parseLimit(text);
    if (!isAmount(limit)) return holdRunLimit(text);
    holdRunLimit(undefined);
    onChange(limit);
  };
  return (
    <div>
      <label htmlFor="openrouter-limit" className="font-medium text-text-primary">
        {t('openrouter.limit')}
      </label>
      <input
        id="openrouter-limit"
        type="text"
        inputMode="decimal"
        value={heldRunLimit ?? applied}
        placeholder={t('openrouter.limit.none')}
        aria-invalid={isInvalid}
        aria-describedby="openrouter-limit-hint"
        onChange={(event) => change(event.target.value)}
        className={`mt-1 ${settingsInputClass(isInvalid)}`}
      />
      <p
        id="openrouter-limit-hint"
        className={`mt-1 text-xs ${isInvalid ? 'text-danger' : 'text-text-secondary'}`}
      >
        {t(isInvalid ? 'openrouter.limit.invalid' : 'openrouter.limit.hint')}
      </p>
    </div>
  );
};

/** Privacy and cost rules. The strict values are the default; lifting one asks first. */
export const OpenRouterRules: React.FC = () => {
  const { tempSettings, setTempSettings } = useSettingsView();
  const { t } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const rules = openRouterSettings(tempSettings.ai.openRouter);
  const change = (next: Partial<OpenRouterSettings>) =>
    setTempSettings((settings) => ({
      ...settings,
      ai: {
        ...settings.ai,
        openRouter: { ...openRouterSettings(settings.ai.openRouter), ...next },
      },
    }));
  const allowsCollection = rules.dataCollection === 'allow';
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium text-text-primary">{t('openrouter.privacy')}</legend>
      <div>
        <Toggle
          id="openrouter-collection"
          checked={allowsCollection}
          onChange={(allow) => (allow ? setIsAsking(true) : change({ dataCollection: 'deny' }))}
        >
          {t('openrouter.collection')}
        </Toggle>
        <p
          className={`mt-1 text-xs ${allowsCollection ? 'text-warning' : 'text-text-secondary'}`}
          role="status"
        >
          {t(allowsCollection ? 'openrouter.collection.on' : 'openrouter.collection.off')}
        </p>
      </div>
      <div>
        <Toggle id="openrouter-zdr" checked={rules.zdr} onChange={(zdr) => change({ zdr })}>
          {t('openrouter.zdr')}
        </Toggle>
        <p className="mt-1 text-xs text-text-secondary">{t('openrouter.zdr.hint')}</p>
      </div>
      <RunLimit value={rules.maxRunUsd} onChange={(maxRunUsd) => change({ maxRunUsd })} />
      {isAsking && (
        <ConfirmationModal
          title={t('openrouter.collection.confirmTitle')}
          message={t('openrouter.collection.confirm')}
          confirmText={t('openrouter.collection.allow')}
          onCancel={() => setIsAsking(false)}
          onConfirm={() => {
            change({ dataCollection: 'allow' });
            setIsAsking(false);
          }}
        />
      )}
    </fieldset>
  );
};
