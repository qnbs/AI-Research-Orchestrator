import { isAbortError } from './errors';

/**
 * Lightweight per-service circuit breaker for client-side external calls.
 * States: closed → open (after failure threshold) → half-open (after cooldown) → closed.
 */

export type CircuitState = 'closed' | 'open' | 'half-open';

export interface CircuitBreakerOptions {
  /** Failures in a row before opening. Default 5. */
  failureThreshold?: number;
  /** Cooldown before half-open probe (ms). Default 30_000. */
  cooldownMs?: number;
  /** Successes in half-open needed to close. Default 1. */
  successThreshold?: number;
  now?: () => number;
  /** Keeps the start of an open period, so that it survives a restart. */
  openedAtStore?: { read(): number | null; write(openedAt: number | null): void };
}

export type WithCircuitBreakerOptions<T> = CircuitBreakerOptions & {
  /** When the promise resolves, treat matching results as breaker failures (default: all resolves succeed). */
  isFailure?: (result: T) => boolean;
};

export class CircuitOpenError extends Error {
  readonly service: string;

  constructor(service: string) {
    super(`Circuit open for service: ${service}`);
    this.name = 'CircuitOpenError';
    this.service = service;
  }
}

export class CircuitBreaker {
  private failures = 0;
  private successes = 0;
  private state: CircuitState = 'closed';
  private openedAt = 0;
  private halfOpenProbeInFlight = false;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly successThreshold: number;
  private readonly now: () => number;
  private readonly openedAtStore: CircuitBreakerOptions['openedAtStore'];

  constructor(
    readonly service: string,
    options: CircuitBreakerOptions = {},
  ) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownMs = options.cooldownMs ?? 30_000;
    this.successThreshold = options.successThreshold ?? 1;
    this.now = options.now ?? Date.now;
    this.openedAtStore = options.openedAtStore;
    const openedAt = this.openedAtStore?.read() ?? null;
    if (openedAt !== null) {
      this.state = 'open';
      // A clock that was set back must not make the pause longer.
      this.openedAt = Math.min(openedAt, this.now());
    }
  }

  getState(): CircuitState {
    this.maybeTransitionToHalfOpen();
    return this.state;
  }

  /** When the open period ends (ms since the epoch), or null when calls are allowed. */
  getOpenUntil(): number | null {
    return this.getState() === 'open' ? this.openedAt + this.cooldownMs : null;
  }

  /** Throws CircuitOpenError if the circuit is open. */
  assertClosed(): void {
    if (this.getState() === 'open') {
      throw new CircuitOpenError(this.service);
    }
  }

  recordSuccess(): void {
    if (this.state === 'half-open') {
      this.successes += 1;
      if (this.successes >= this.successThreshold) {
        this.reset();
      }
      return;
    }
    this.failures = 0;
  }

  recordFailure(): void {
    this.maybeTransitionToHalfOpen();
    if (this.state === 'open') {
      return;
    }
    if (this.state === 'half-open') {
      this.trip();
      return;
    }
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.trip();
    }
  }

  reset(): void {
    this.failures = 0;
    this.successes = 0;
    this.state = 'closed';
    this.openedAt = 0;
    this.halfOpenProbeInFlight = false;
    this.openedAtStore?.write(null);
  }

  tryAcquireHalfOpenProbe(): boolean {
    if (this.getState() !== 'half-open') return true;
    if (this.halfOpenProbeInFlight) return false;
    this.halfOpenProbeInFlight = true;
    return true;
  }

  releaseHalfOpenProbe(): void {
    this.halfOpenProbeInFlight = false;
  }

  private trip(): void {
    this.state = 'open';
    this.openedAt = this.now();
    this.openedAtStore?.write(this.openedAt);
    this.successes = 0;
    this.halfOpenProbeInFlight = false;
  }

  private maybeTransitionToHalfOpen(): void {
    if (this.state !== 'open') return;
    if (this.now() - this.openedAt >= this.cooldownMs) {
      this.state = 'half-open';
      this.successes = 0;
      this.halfOpenProbeInFlight = false;
    }
  }
}

const breakers = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(
  service: string,
  options?: CircuitBreakerOptions,
): CircuitBreaker {
  let breaker = breakers.get(service);
  if (!breaker) {
    breaker = new CircuitBreaker(service, options);
    breakers.set(service, breaker);
  }
  return breaker;
}

/** Test helper — clears the shared registry. */
export function resetAllCircuitBreakers(): void {
  breakers.clear();
}

/**
 * Run an async operation guarded by a named circuit breaker.
 */
export async function withCircuitBreaker<T>(
  service: string,
  fn: () => Promise<T>,
  options?: WithCircuitBreakerOptions<T>,
): Promise<T> {
  const breaker = getCircuitBreaker(service, options);
  breaker.assertClosed();
  const acquiredProbe = breaker.tryAcquireHalfOpenProbe();
  if (!acquiredProbe) {
    throw new CircuitOpenError(service);
  }
  try {
    const result = await fn();
    if (options?.isFailure?.(result)) {
      breaker.recordFailure();
    } else {
      breaker.recordSuccess();
    }
    return result;
  } catch (error) {
    if (error instanceof CircuitOpenError) throw error;
    if (isAbortError(error)) throw error;
    breaker.recordFailure();
    throw error;
  } finally {
    breaker.releaseHalfOpenProbe();
  }
}
