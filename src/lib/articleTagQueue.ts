import type { RefObject } from 'react';

export interface ArticleTagSnapshot {
  pmid: string;
  committedTags: readonly string[];
}

export interface EnqueueTagMutationOptions extends ArticleTagSnapshot {
  mutate: (currentTags: string[]) => string[] | null;
  updateTags: (pmid: string, newTags: string[]) => Promise<void>;
  isMounted: RefObject<boolean>;
  activePmidRef: RefObject<string>;
  onSuccess?: () => void;
}

interface PmidQueueState {
  pmid: string;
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

  syncCommittedTags(snapshot: ArticleTagSnapshot): void {
    const state = this.queues.get(snapshot.pmid);
    if (state && state.inFlight === 0) {
      state.latestTags = [...snapshot.committedTags];
    }
  }

  private getOrCreateState(snapshot: ArticleTagSnapshot): PmidQueueState {
    const existing = this.queues.get(snapshot.pmid);
    if (!existing) {
      const created: PmidQueueState = {
        pmid: snapshot.pmid,
        tail: Promise.resolve(),
        inFlight: 0,
        latestTags: [...snapshot.committedTags],
      };
      this.queues.set(snapshot.pmid, created);
      return created;
    }
    if (existing.inFlight === 0) {
      existing.latestTags = [...snapshot.committedTags];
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

  private releaseState(queueState: PmidQueueState): void {
    queueState.inFlight -= 1;
    if (queueState.inFlight === 0 && this.queues.get(queueState.pmid) === queueState) {
      this.queues.delete(queueState.pmid);
    }
  }

  enqueue(options: EnqueueTagMutationOptions): Promise<void> {
    const queueState = this.getOrCreateState(options);
    queueState.inFlight += 1;
    const settled = queueState.tail
      .then(() => this.executeMutation(queueState, options))
      .finally(() => this.releaseState(queueState));
    queueState.tail = settled;
    return settled;
  }
}
