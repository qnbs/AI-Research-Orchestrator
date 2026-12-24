/**
 * The pause after repeated rate limits of OpenRouter (ADR 0010, decision 8). Kept apart from the
 * adapter, so Settings can show and lift it without loading the SDK.
 */
import { CircuitBreaker } from '../../lib/circuitBreaker';

export const OPENROUTER_PAUSE_MS = 5 * 60_000;
/** Rate limits in a row, counting every answer, before requests pause. */
const RATE_LIMITS_BEFORE_PAUSE = 4;
const STORAGE_KEY = 'aro-openrouter-paused-at';

const listeners = new Set<() => void>();

/** Calls the listener when a pause starts or is lifted. Returns the way to stop. */
export function onOpenRouterPauseChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Without storage the pause still works, but does not survive a restart. */
const openedAtStore = {
  read(): number | null {
    try {
      const value = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  },
  write(openedAt: number | null): void {
    try {
      if (openedAt === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, String(openedAt));
    } catch {
      // Blocked or full storage must not break a request.
    }
    for (const listener of listeners) listener();
  },
};

let breaker: CircuitBreaker | null = null;

export function openRouterBreaker(): CircuitBreaker {
  breaker ??= new CircuitBreaker('openrouter', {
    failureThreshold: RATE_LIMITS_BEFORE_PAUSE,
    cooldownMs: OPENROUTER_PAUSE_MS,
    openedAtStore,
  });
  return breaker;
}

/** When the pause ends (ms since the epoch), or null when requests may be sent. */
export function openRouterPausedUntil(): number | null {
  return openRouterBreaker().getOpenUntil();
}

/** Lifts the pause by hand. */
export function resumeOpenRouter(): void {
  openRouterBreaker().reset();
}

/** Test helper: the next call reads the stored pause again, as after a restart. */
export function reloadOpenRouterPauseForTests(): void {
  breaker = null;
}
