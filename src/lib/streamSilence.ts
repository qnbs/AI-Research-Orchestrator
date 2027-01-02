/** Ends a streamed answer when the connection stays open but nothing arrives any more. */

/** The time until the first part: slow models may think before they write. */
export const FIRST_PART_LIMIT_MS = 5 * 60_000;
export const SILENCE_LIMIT_MS = 90_000;

/** A stream of an AI SDK. Its controller closes the connection when available. */
export type ClosableStream<T> = AsyncIterable<T> & { controller?: AbortController };

async function within<T>(
  pending: Promise<T>,
  limitMs: number,
  silent: () => Error,
  onTimeout?: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // Reject before invoking onTimeout so a synchronous abort rejection cannot win Promise.race.
      reject(silent());
      onTimeout?.();
    }, limitMs);
  });
  try {
    return await Promise.race([pending, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Bounds stream creation with the same first-part deadline as the first chunk. */
export function withinFirstPartLimit<T>(
  pending: Promise<T>,
  silent: () => Error,
  onTimeout?: () => void,
): Promise<T> {
  return within(pending, FIRST_PART_LIMIT_MS, silent, onTimeout);
}

/** Passes the parts on. Throws the error from `silent` after too long a gap. */
export async function* limitSilence<T>(
  stream: ClosableStream<T>,
  silent: () => Error,
  controller: AbortController | undefined = stream.controller,
  callerSignal?: AbortSignal,
): AsyncGenerator<T> {
  const parts = stream[Symbol.asyncIterator]();
  let limitMs = FIRST_PART_LIMIT_MS;
  try {
    for (;;) {
      const part = await within(parts.next(), limitMs, silent);
      if (part.done) break;
      yield part.value;
      limitMs = SILENCE_LIMIT_MS;
    }
    // The SDK ends a cancelled stream like a finished one.
    if (controller?.signal.aborted || callerSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
  } finally {
    controller?.abort();
  }
}
