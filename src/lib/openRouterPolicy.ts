import { isFreeOpenRouterModel } from '../services/providers/modelCatalog';

/**
 * What the user allows OpenRouter to do. Anything unknown or damaged counts as the strict value,
 * so a protection can only be lifted by the user in Settings.
 */
export interface OpenRouterPrivacy {
  /** `deny`: only providers that do not collect prompts. */
  dataCollection: 'deny' | 'allow';
  /** Only providers that store nothing (zero data retention). */
  zdr: boolean;
}

export interface OpenRouterSettings extends OpenRouterPrivacy {
  /** Highest cost of one research run in USD; null means no limit. */
  maxRunUsd: number | null;
  /**
   * The model that cost nothing when the user chose it, if its name does not say so. It stays
   * free of charge or is refused, until the user chooses again.
   */
  freeModel?: string;
}

type Stored = Partial<Record<keyof OpenRouterSettings, unknown>> | undefined;

const readLimit = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

const readFreeModel = (value: unknown): Pick<OpenRouterSettings, 'freeModel'> =>
  typeof value === 'string' && value !== '' ? { freeModel: value } : {};

export const openRouterSettings = (stored: Stored): OpenRouterSettings => ({
  dataCollection: stored?.dataCollection === 'allow' ? 'allow' : 'deny',
  zdr: stored?.zdr === true,
  maxRunUsd: readLimit(stored?.maxRunUsd),
  ...readFreeModel(stored?.freeModel),
});

/** The rules after the user has chosen a model from the list at this price (null: unknown). */
export function chooseOpenRouterModel(
  stored: Stored,
  model: string,
  price: { input: number; output: number } | null,
): OpenRouterSettings {
  const isUnnamedFree = price?.input === 0 && price.output === 0 && !isFreeOpenRouterModel(model);
  return openRouterSettings({ ...stored, freeModel: isUnnamedFree ? model : undefined });
}

/**
 * An imported file can make the rules stricter, never looser. Of two free choices the one for
 * the model that is `selected` after the import counts, so no import lifts its protection.
 */
export function stricterOpenRouterSettings(
  before: Stored,
  imported: Stored,
  selected: string,
): OpenRouterSettings {
  const [a, b] = [openRouterSettings(before), openRouterSettings(imported)];
  const limits = [a.maxRunUsd, b.maxRunUsd].filter((limit) => limit !== null);
  return {
    dataCollection: a.dataCollection === 'allow' && b.dataCollection === 'allow' ? 'allow' : 'deny',
    zdr: a.zdr || b.zdr,
    maxRunUsd: limits.length > 0 ? Math.min(...limits) : null,
    ...readFreeModel(b.freeModel === selected ? selected : (a.freeModel ?? b.freeModel)),
  };
}
