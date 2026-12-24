import React, { useId, useMemo, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useTranslation } from '../../hooks/useTranslation';
import {
  filterOpenRouterModels,
  isFreeModel,
  returnsJson,
  type ModelFilter,
  type OpenRouterModel,
} from '../../lib/openRouterModels';
import { OPENROUTER_FREE_ROUTER } from '../../services/providers/modelCatalog';
import type { OpenRouterCatalog } from '../../services/providers/openrouterCatalog';
import { XIcon } from '../icons/XIcon';
import { UiBadge, UiButton, UiIconButton } from '../ui/UiPrimitives';
import { settingsInputClass } from './settingsInputClass';

/** More rows than this make the list slow on weak phones. */
const MAX_ROWS = 60;
const CONTEXT_STEPS = [32_000, 128_000, 1_000_000];
const PRICE_STEPS = [1, 5, 15];

/** A price below one cent keeps its first digits: it must not look like free. */
const formatPrice = (usd: number): string =>
  usd > 0 && usd < 0.01
    ? usd.toLocaleString('en', { maximumSignificantDigits: 2 })
    : String(Number(usd.toFixed(2)));

const ModelBadges: React.FC<{ model: OpenRouterModel; isBlocked: boolean }> = ({
  model,
  isBlocked,
}) => {
  const { t, lang } = useTranslation();
  const isRandom = model.id === OPENROUTER_FREE_ROUTER;
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {isFreeModel(model) ? (
        <UiBadge tone="success">
          {t(isRandom ? 'openrouter.model.random' : 'openrouter.model.free')}
        </UiBadge>
      ) : (
        <UiBadge>
          {model.price
            ? t('openrouter.model.price', {
                input: formatPrice(model.price.input),
                output: formatPrice(model.price.output),
              })
            : t('openrouter.model.priceUnknown')}
        </UiBadge>
      )}
      <UiBadge>
        {t('openrouter.model.context', { count: model.contextLength.toLocaleString(lang) })}
      </UiBadge>
      {!returnsJson(model) && <UiBadge tone="warning">{t('openrouter.model.noJson')}</UiBadge>}
      {isBlocked && <UiBadge tone="warning">{t('openrouter.model.blocked')}</UiBadge>}
      {model.expiresOn && (
        <UiBadge tone="warning">
          {t('openrouter.model.expires', {
            date: new Date(model.expiresOn).toLocaleDateString(lang, { timeZone: 'UTC' }),
          })}
        </UiBadge>
      )}
    </span>
  );
};

const Filters: React.FC<{
  filter: ModelFilter;
  onChange: (change: Partial<ModelFilter>) => void;
}> = ({ filter, onChange }) => {
  const { t, lang } = useTranslation();
  const id = useId();
  return (
    <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={`${id}search`} className="text-sm font-medium text-text-primary">
          {t('openrouter.picker.search')}
        </label>
        <input
          id={`${id}search`}
          type="search"
          value={filter.search}
          onChange={(event) => onChange({ search: event.target.value })}
          autoComplete="off"
          className={`mt-1 ${settingsInputClass(false)}`}
        />
      </div>
      {(
        [
          ['freeOnly', 'openrouter.picker.free'],
          ['jsonOnly', 'openrouter.picker.json'],
        ] as const
      ).map(([name, label]) => (
        <label key={name} className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
          <input
            type="checkbox"
            checked={filter[name]}
            onChange={(event) => onChange({ [name]: event.target.checked })}
            className="h-5 w-5 accent-brand-accent"
          />
          {t(label)}
        </label>
      ))}
      <label className="text-sm font-medium text-text-primary">
        {t('openrouter.picker.context')}
        <select
          value={filter.minContext}
          onChange={(event) => onChange({ minContext: Number(event.target.value) })}
          className={`mt-1 ${settingsInputClass(false)}`}
        >
          <option value={0}>{t('openrouter.picker.contextAny')}</option>
          {CONTEXT_STEPS.map((count) => (
            <option key={count} value={count}>
              {t('openrouter.picker.contextMin', { count: count.toLocaleString(lang) })}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-text-primary">
        {t('openrouter.picker.price')}
        <select
          value={filter.maxPrice ?? ''}
          onChange={(event) =>
            onChange({ maxPrice: event.target.value ? Number(event.target.value) : null })
          }
          className={`mt-1 ${settingsInputClass(false)}`}
        >
          <option value="">{t('openrouter.picker.priceAny')}</option>
          {PRICE_STEPS.map((price) => (
            <option key={price} value={price}>
              {t('openrouter.picker.priceMax', { price })}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};

interface OpenRouterModelPickerProps {
  catalog: OpenRouterCatalog;
  selected: string;
  onSelect: (model: string) => void;
  onClose: () => void;
}

/** A large sheet from below on phones, a dialog on wider screens. */
export const OpenRouterModelPicker: React.FC<OpenRouterModelPickerProps> = ({
  catalog,
  selected,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  // The close button gets the focus, so no phone opens its keyboard before the search is tapped.
  const panelRef = useFocusTrap<HTMLDivElement>(true, { onEscape: onClose, lockScroll: true });
  const [filter, setFilter] = useState<ModelFilter>({
    search: '',
    freeOnly: false,
    jsonOnly: true,
    minContext: 0,
    maxPrice: null,
  });
  const found = useMemo(
    () => filterOpenRouterModels(catalog.models, filter),
    [catalog.models, filter],
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-[92dvh] w-full flex-col rounded-t-2xl border border-border bg-surface shadow-2xl sm:m-4 sm:h-[85dvh] sm:max-w-2xl sm:rounded-lg"
      >
        <div className="flex items-center justify-between border-b border-border py-2 pl-4 pr-2">
          <h3 id={titleId} className="text-lg font-bold text-text-primary">
            {t('openrouter.picker.title')}
          </h3>
          <UiIconButton onClick={onClose} label={t('common.close')}>
            <XIcon className="h-5 w-5" />
          </UiIconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <Filters
            filter={filter}
            onChange={(change) => setFilter((current) => ({ ...current, ...change }))}
          />
          <p role="status" className="px-4 pt-3 text-sm text-text-secondary">
            {found.length === 0 && t('openrouter.picker.none')}
            {found.length > MAX_ROWS &&
              t('openrouter.picker.more', { shown: MAX_ROWS, count: found.length })}
            {found.length > 0 &&
              found.length <= MAX_ROWS &&
              t('openrouter.picker.results', { count: found.length })}
          </p>
          <ul className="space-y-2 p-4">
            {found.slice(0, MAX_ROWS).map((model) => (
              <li key={model.id}>
                <button
                  type="button"
                  aria-current={model.id === selected || undefined}
                  onClick={() => onSelect(model.id)}
                  className="w-full rounded-md border border-border bg-background p-3 text-left hover:bg-surface-hover focus-ring-aa aria-[current=true]:border-brand-accent"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-text-primary">{model.name}</span>
                    {model.id === selected && (
                      <span className="shrink-0 text-xs font-semibold text-brand-accent">
                        {t('openrouter.model.selected')}
                      </span>
                    )}
                  </span>
                  <span className="block break-all font-mono text-xs text-text-secondary">
                    {model.id}
                  </span>
                  <ModelBadges
                    model={model}
                    isBlocked={catalog.allowed !== null && !catalog.allowed.has(model.id)}
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
        {/* Always the last stop, so the focus stays inside while the list changes. */}
        <div className="flex justify-end border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <UiButton variant="secondary" onClick={onClose}>
            {t('common.close')}
          </UiButton>
        </div>
      </div>
    </div>
  );
};
