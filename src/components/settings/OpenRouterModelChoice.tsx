import React, { useRef, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../i18n/translations';
import { freeAlternatives, isFreeModel, returnsJson } from '../../lib/openRouterModels';
import {
  OPENROUTER_FREE_ROUTER,
  OPENROUTER_MODEL_SUGGESTIONS,
} from '../../services/providers/modelCatalog';
import type { OpenRouterCatalog } from '../../services/providers/openrouterCatalog';
import { UiButton } from '../ui/UiPrimitives';
import { OpenRouterModelPicker } from './OpenRouterModelPicker';
import { useSettingsView } from './SettingsViewContext';
import type { StoredKey } from './useModelList';
import { useOpenRouterCatalog } from './useOpenRouterCatalog';

/** Why a run with this model would fail, as far as the lists can tell. */
function findProblem(
  { models, allowed }: OpenRouterCatalog,
  selected: string,
): TranslationKey | undefined {
  if (!selected) return undefined;
  const model = models.find(({ id }) => id === selected);
  // An account can also have models of its own that the public list does not name.
  if (!model) return allowed?.has(selected) ? undefined : 'openrouter.missing';
  if (allowed && !allowed.has(selected)) return 'openrouter.blocked';
  return returnsJson(model) ? undefined : 'openrouter.noJson';
}

export const OpenRouterModelChoice: React.FC<{ storedKey: StoredKey | null }> = ({ storedKey }) => {
  const { tempSettings, setTempSettings } = useSettingsView();
  const { t, lang } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const state = useOpenRouterCatalog(storedKey);
  const selected = tempSettings.ai.model.trim();
  const select = (model: string) => {
    setTempSettings((settings) => ({ ...settings, ai: { ...settings.ai, model } }));
    setIsOpen(false);
    // The button of an alternative goes away with the warning, and the focus with it.
    chooseRef.current?.focus();
  };

  if (state.status !== 'loaded') {
    return (
      <p role="status" className="mt-1 text-xs text-text-secondary">
        {t(state.status === 'loading' ? 'openrouter.catalog.loading' : 'openrouter.catalog.failed')}
      </p>
    );
  }
  const { catalog } = state;
  const problem = findProblem(catalog, selected);
  const { models, allowed } = catalog;
  const usable = allowed ? models.filter(({ id }) => allowed.has(id)) : models;
  return (
    <div className="mt-2 space-y-2">
      {problem && (
        <div
          role="alert"
          className="space-y-2 rounded-md border border-warning/60 bg-warning/10 px-3 py-2 text-sm text-text-primary"
        >
          <p className="break-words">{t(problem, { model: selected })}</p>
          <div className="flex flex-wrap gap-2">
            {freeAlternatives(usable, selected, OPENROUTER_MODEL_SUGGESTIONS).map((model) => (
              <UiButton key={model.id} variant="secondary" onClick={() => select(model.id)}>
                {model.name}
              </UiButton>
            ))}
          </div>
        </div>
      )}
      {selected === OPENROUTER_FREE_ROUTER && (
        <p className="text-sm text-text-secondary">{t('openrouter.randomModel')}</p>
      )}
      <UiButton
        ref={chooseRef}
        variant="secondary"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
      >
        {t('openrouter.choose')}
      </UiButton>
      <p className="text-xs text-text-secondary">
        {t('openrouter.catalog.loaded', {
          count: models.length,
          free: models.filter(isFreeModel).length,
          date: new Date(catalog.loadedAt).toLocaleDateString(lang),
        })}
      </p>
      {catalog.isUnchecked && (
        <p role="status" className="text-sm text-text-secondary">
          {t('openrouter.catalog.unchecked')}
        </p>
      )}
      {isOpen && (
        <OpenRouterModelPicker
          catalog={catalog}
          selected={selected}
          onSelect={select}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
};
