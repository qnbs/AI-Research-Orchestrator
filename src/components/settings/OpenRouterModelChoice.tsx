import React, { useRef, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../i18n/translations';
import {
  costsNothing,
  freeAlternatives,
  isFreeModel,
  returnsJson,
  type OpenRouterModel,
} from '../../lib/openRouterModels';
import { chooseOpenRouterModel, openRouterSettings } from '../../lib/openRouterPolicy';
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

function findModelProblem(
  model: OpenRouterModel,
  freeModel: string | undefined,
): TranslationKey | undefined {
  if (freeModel === model.id && !costsNothing(model)) {
    return model.price ? 'openrouter.nowPaid' : 'openrouter.noLongerFree';
  }
  return returnsJson(model) ? undefined : 'openrouter.noJson';
}

/** Stores the choice, and whether the model cost nothing at that time. */
function useSelectModel(models: readonly OpenRouterModel[]): (model: string) => void {
  const { setTempSettings } = useSettingsView();
  return (model) => {
    const price = models.find(({ id }) => id === model)?.price ?? null;
    setTempSettings((settings) => {
      const openRouter = chooseOpenRouterModel(settings.ai.openRouter, model, price);
      return { ...settings, ai: { ...settings.ai, model, openRouter } };
    });
  };
}

/** Why a run with this model would fail, as far as the lists can tell. */
function findProblem(
  { models, allowed }: OpenRouterCatalog,
  selected: string,
  freeModel: string | undefined,
): TranslationKey | undefined {
  if (!selected) return undefined;
  const model = models.find(({ id }) => id === selected);
  // An account can also have models of its own that the public list does not name.
  if (!model) return allowed?.has(selected) ? undefined : 'openrouter.missing';
  if (allowed && !allowed.has(selected)) return 'openrouter.blocked';
  return findModelProblem(model, freeModel);
}

/** Warns about the chosen model and offers free ones instead. */
const ModelProblem: React.FC<{
  catalog: OpenRouterCatalog;
  selected: string;
  onSelect: (model: string) => void;
}> = ({ catalog, selected, onSelect }) => {
  const { tempSettings } = useSettingsView();
  const { t } = useTranslation();
  const { freeModel } = openRouterSettings(tempSettings.ai.openRouter);
  const problem = findProblem(catalog, selected, freeModel);
  if (!problem) return null;
  const { models, allowed } = catalog;
  const usable = allowed ? models.filter(({ id }) => allowed.has(id)) : models;
  return (
    <div
      role="alert"
      className="space-y-2 rounded-md border border-warning/60 bg-warning/10 px-3 py-2 text-sm text-text-primary"
    >
      <p className="break-words">{t(problem, { model: selected })}</p>
      <div className="flex flex-wrap gap-2">
        {freeAlternatives(usable, selected, OPENROUTER_MODEL_SUGGESTIONS).map((model) => (
          <UiButton key={model.id} variant="secondary" onClick={() => onSelect(model.id)}>
            {model.name}
          </UiButton>
        ))}
      </div>
    </div>
  );
};

export const OpenRouterModelChoice: React.FC<{ storedKey: StoredKey | null }> = ({ storedKey }) => {
  const { tempSettings } = useSettingsView();
  const { t, lang } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const state = useOpenRouterCatalog(storedKey);
  const selected = tempSettings.ai.model.trim();
  const models = state.status === 'loaded' ? state.catalog.models : [];
  const store = useSelectModel(models);
  const select = (model: string) => {
    store(model);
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
  return (
    <div className="mt-2 space-y-2">
      <ModelProblem catalog={catalog} selected={selected} onSelect={select} />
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
