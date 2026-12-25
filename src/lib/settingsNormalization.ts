import type { AppLanguage, CyberTheme, Settings } from '../types';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { AIProviderSelection } from '../services/providers/types';
import { getProviderMeta } from '../services/providers/provider';
import { isStoredModelValidForProvider, successorForStoredModel } from './settingsModelValidation';
import { openRouterSettings } from './openRouterPolicy';
import { clampScanDefaults } from './scanLimits';
import { isPlainObject } from './settingsMerge';

const VALID_PROVIDERS: AIProviderSelection[] = [
  'gemini',
  'openai',
  'anthropic',
  'openrouter',
  'ollama',
  'heuristic',
];

const VALID_THEMES: CyberTheme[] = ['dark', 'light', 'matrix'];
const VALID_LANGUAGES: AppLanguage[] = ['en', 'de'];

function isValidProvider(value: unknown): value is AIProviderSelection {
  return typeof value === 'string' && VALID_PROVIDERS.includes(value as AIProviderSelection);
}

function isValidTheme(value: unknown): value is CyberTheme {
  return typeof value === 'string' && VALID_THEMES.includes(value as CyberTheme);
}

function isValidAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && VALID_LANGUAGES.includes(value as AppLanguage);
}

function mergeSection<T extends object>(baselineSection: T, candidate: unknown): T {
  if (!isPlainObject(candidate)) return baselineSection;
  return { ...baselineSection, ...(candidate as Partial<T>) };
}

function mergeAiSettings(storedAiCandidate: unknown, baselineAi: Settings['ai']): Settings['ai'] {
  const storedAi = isPlainObject(storedAiCandidate)
    ? (storedAiCandidate as Partial<Settings['ai']>)
    : undefined;
  const effectiveProvider = isValidProvider(storedAi?.provider)
    ? storedAi.provider
    : (baselineAi.provider ?? 'gemini');
  const providerMeta = getProviderMeta(effectiveProvider);
  const storedModel = typeof storedAi?.model === 'string' ? storedAi.model : undefined;
  const isModelValid = isStoredModelValidForProvider(effectiveProvider, storedModel);
  const model = isModelValid ? storedModel!.trim() : providerMeta.defaultModel;

  return {
    ...baselineAi,
    ...(storedAi ?? {}),
    provider: effectiveProvider,
    model,
    ncbiApiKey: '',
    openRouter: openRouterSettings(storedAi?.openRouter),
    researchAssistant: mergeSection(baselineAi.researchAssistant, storedAi?.researchAssistant),
  };
}

function mergeExportSettings(
  storedExportCandidate: unknown,
  baselineExport: Settings['export'],
): Settings['export'] {
  const storedExport = isPlainObject(storedExportCandidate) ? storedExportCandidate : {};
  return {
    pdf: mergeSection(baselineExport.pdf, storedExport.pdf),
    csv: mergeSection(baselineExport.csv, storedExport.csv),
    citation: mergeSection(baselineExport.citation, storedExport.citation),
  };
}

function mergeAppearanceSettings(
  storedAppearanceCandidate: unknown,
  baselineAppearance: Settings['appearance'],
): Settings['appearance'] {
  const storedAppearance = isPlainObject(storedAppearanceCandidate)
    ? storedAppearanceCandidate
    : {};
  return {
    ...mergeSection(baselineAppearance, storedAppearance),
    customColors: mergeSection(baselineAppearance.customColors, storedAppearance.customColors),
  };
}

function mergeSettingsWithDefaults(
  storedSettings: Partial<Settings>,
  baseline: Settings,
): Settings {
  const record: Record<string, unknown> = isPlainObject(storedSettings)
    ? { ...storedSettings }
    : {};
  delete record.id;
  return {
    // Fields a newer app version stored stay in place for the next save.
    ...record,
    theme: isValidTheme(record.theme) ? record.theme : baseline.theme,
    appLanguage: isValidAppLanguage(record.appLanguage) ? record.appLanguage : baseline.appLanguage,
    appearance: mergeAppearanceSettings(record.appearance, baseline.appearance),
    performance: mergeSection(baseline.performance, record.performance),
    notifications: mergeSection(baseline.notifications, record.notifications),
    ai: mergeAiSettings(record.ai, baseline.ai),
    defaults: mergeSection(baseline.defaults, record.defaults),
    export: mergeExportSettings(record.export, baseline.export),
    knowledgeBase: mergeSection(baseline.knowledgeBase, record.knowledgeBase),
    hasCompletedOnboarding:
      typeof record.hasCompletedOnboarding === 'boolean'
        ? record.hasCompletedOnboarding
        : baseline.hasCompletedOnboarding,
    developerMode:
      typeof record.developerMode === 'boolean' ? record.developerMode : baseline.developerMode,
  };
}

/** Completes a stored settings row with defaults and drops values the app cannot use. */
export function normalizeStoredSettings(
  storedSettings: Partial<Settings>,
  baseline: Settings = defaultSettings,
): { settings: Settings; retiredModel?: { old: string; next: string } } {
  const merged = mergeSettingsWithDefaults(storedSettings, baseline);
  const successor = successorForStoredModel(merged.ai);
  const settings: Settings = {
    ...merged,
    ai: successor ? { ...merged.ai, model: successor } : merged.ai,
    // A value stored before the limits were enforced would stay "not applied" for good.
    defaults: clampScanDefaults(merged.defaults),
  };
  return successor
    ? { settings, retiredModel: { old: merged.ai.model, next: successor } }
    : { settings };
}
