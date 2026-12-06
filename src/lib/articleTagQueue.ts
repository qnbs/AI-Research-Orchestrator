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

  private getOrCreateState(pmid: string, committedTags: readonly string[]): PmidQueueState {
    const existing = this.queues.get(pmid);
    if (!existing) {
      const created: PmidQueueState = {
        tail: Promise.resolve(),
        inFlight: 0,
        latestTags: [...committedTags],
      };
      this.queues.set(pmid, created);
      return created;
    }
    if (existing.inFlight === 0) {
      existing.latestTags = [...committedTags];
    }
    return existing;
  }

  private async executeMutation(
    queueState: PmidQueueState,
    options: EnqueueTagMutationOptions,
  ): Promise<void> {
    const nextTags = options.mutate([...queueState.latestTags]);
    if (!nextTags) return;
    try {
      await options.updateTags(options.pmid, nextTags);
      queueState.latestTags = nextTags;
      if (options.isMounted.current && options.activePmidRef.current === options.pmid) {
        options.onSuccess?.();
      }
    } catch {
      // KnowledgeBaseContext surfaces the persistence error notification.
    }
  }

  private releaseState(pmid: string, queueState: PmidQueueState): void {
    queueState.inFlight -= 1;
    if (queueState.inFlight === 0 && this.queues.get(pmid) === queueState) {
      this.queues.delete(pmid);
    }
  }

  enqueue(options: EnqueueTagMutationOptions): Promise<void> {
    const queueState = this.getOrCreateState(options.pmid, options.committedTags);
    queueState.inFlight += 1;
    const settled = queueState.tail
      .then(() => this.executeMutation(queueState, options))
      .finally(() => this.releaseState(options.pmid, queueState));
    queueState.tail = settled;
    return settled;
  }
}
