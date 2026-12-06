import type { RefObject } from 'react';

export interface EnqueueTagMutationOptions {
  pmid: string;
  committedTags: readonly string[];
  mutate: (currentTags: string[]) => string[] | null;
  updateTags: (pmid: string, newTags: string[]) => Promise<void>;
  isMounted: RefObject<boolean>;
  activePmidRef: RefObject<string>;
  onSuccess?: () => void;
}

interface PmidQueueState {
  tail: Promise<void>;
  inFlight: number;
  latestTags: string[];
}

/**
 * Serializes per-article tag persistence so concurrent add/remove clicks never
 * overwrite each other with stale props, and failed writes do not pollute
 * subsequent queued mutations.
 */
export class ArticleTagWriteQueue {
  private readonly queues = new Map<string, PmidQueueState>();

  syncCommittedTags(pmid: string, committedTags: readonly string[]): void {
    const state = this.queues.get(pmid);
    if (state && state.inFlight === 0) {
      state.latestTags = [...committedTags];
    }
  }

  enqueue(options: EnqueueTagMutationOptions): Promise<void> {
    const { pmid, committedTags, mutate, updateTags, isMounted, activePmidRef, onSuccess } =
      options;
    let state = this.queues.get(pmid);
    if (!state) {
      state = { tail: Promise.resolve(), inFlight: 0, latestTags: [...committedTags] };
      this.queues.set(pmid, state);
    } else if (state.inFlight === 0) {
      state.latestTags = [...committedTags];
    }

    const queueState = state;
    queueState.inFlight += 1;

    const run = queueState.tail.then(async () => {
      const nextTags = mutate([...queueState.latestTags]);
      if (!nextTags) return;
      try {
        await updateTags(pmid, nextTags);
        queueState.latestTags = nextTags;
        if (isMounted.current && activePmidRef.current === pmid) {
          onSuccess?.();
        }
      } catch {
        // KnowledgeBaseContext surfaces the persistence error notification.
      }
    });

    const settled = run.finally(() => {
      queueState.inFlight -= 1;
      if (queueState.inFlight === 0 && this.queues.get(pmid) === queueState) {
        this.queues.delete(pmid);
      }
    });

    queueState.tail = settled;
    return settled;
  }
}
