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
}

type Stored = Partial<Record<keyof OpenRouterSettings, unknown>> | undefined;

const readLimit = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

export const openRouterSettings = (stored: Stored): OpenRouterSettings => ({
  dataCollection: stored?.dataCollection === 'allow' ? 'allow' : 'deny',
  zdr: stored?.zdr === true,
  maxRunUsd: readLimit(stored?.maxRunUsd),
});

/** An imported file can make the rules stricter, never looser. */
export function stricterOpenRouterSettings(before: Stored, imported: Stored): OpenRouterSettings {
  const [a, b] = [openRouterSettings(before), openRouterSettings(imported)];
  const limits = [a.maxRunUsd, b.maxRunUsd].filter((limit) => limit !== null);
  return {
    dataCollection: a.dataCollection === 'allow' && b.dataCollection === 'allow' ? 'allow' : 'deny',
    zdr: a.zdr || b.zdr,
    maxRunUsd: limits.length > 0 ? Math.min(...limits) : null,
  };
}
