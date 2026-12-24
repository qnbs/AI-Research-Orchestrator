import React, { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { openRouterSettings, type OpenRouterSettings } from '../../lib/openRouterPolicy';
import { ConfirmationModal } from '../ConfirmationModal';
import { Toggle } from '../Toggle';
import { settingsInputClass } from './settingsInputClass';
import { useSettingsView } from './SettingsViewContext';

const RunLimit: React.FC<{ value: number | null; onChange: (value: number | null) => void }> = ({
  value,
  onChange,
}) => {
  const { t } = useTranslation();
  // Keeps an unfinished input like "0." on screen; only a valid number is applied.
  const [text, setText] = useState(value === null ? '' : String(value));
  const parse = (input: string) => Number(input.trim().replace(',', '.'));
  const isInvalid = text.trim() !== '' && !(parse(text) >= 0 && Number.isFinite(parse(text)));
  return (
    <div>
      <label htmlFor="openrouter-limit" className="font-medium text-text-primary">
        {t('openrouter.limit')}
      </label>
      <input
        id="openrouter-limit"
        type="text"
        inputMode="decimal"
        value={text}
        placeholder={t('openrouter.limit.none')}
        aria-invalid={isInvalid}
        aria-describedby="openrouter-limit-hint"
        onChange={(event) => {
          const input = event.target.value;
          setText(input);
          const limit = parse(input);
          if (input.trim() === '') onChange(null);
          else if (limit >= 0 && Number.isFinite(limit)) onChange(limit);
        }}
        className={`mt-1 ${settingsInputClass(isInvalid)}`}
      />
      <p id="openrouter-limit-hint" className="mt-1 text-xs text-text-secondary">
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
