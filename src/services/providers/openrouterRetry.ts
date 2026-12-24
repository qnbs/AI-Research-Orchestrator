/** Decides whether a failed request to OpenRouter is sent again, and when. */
import {
  classify,
  LONGEST_WAIT_MS,
  readDetails,
  requestedWait,
  type ErrorDetails,
} from './openrouterErrors';

/** Short disturbances that often pass without OpenRouter naming a time. */
const TRANSIENT: unknown[] = [408, 502, 503];
const MAY_PASS: unknown[] = [402, 429, ...TRANSIENT];
const FIRST_WAIT_MS = 1_000;

function mayPass(details: ErrorDetails, now: number): boolean {
  if (details.headers?.get('X-Should-Retry') === 'false') return false;
  // Waiting does not change which providers fit the routing rules.
  return MAY_PASS.includes(details.status) && classify(details, now) !== 'PROVIDER_NO_MATCH';
}

const ownWait = ({ status }: ErrorDetails, attempt: number): number =>
  TRANSIENT.includes(status) ? FIRST_WAIT_MS * 2 ** attempt * (1 + Math.random() / 5) : Infinity;

/** The wait before one more try, or undefined when trying again is pointless. */
export function waitBeforeRetry(
  error: unknown,
  attempt: number,
  now = Date.now(),
): number | undefined {
  const details = readDetails(error);
  if (!mayPass(details, now)) return undefined;
  const wait = requestedWait(details, now) ?? ownWait(details, attempt);
  return wait <= LONGEST_WAIT_MS ? wait : undefined;
}
