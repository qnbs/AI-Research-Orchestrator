import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SETTINGS_SYNC_CHANNEL,
  notifySettingsUpdated,
  reconcilePeerWithLocalEdits,
  subscribeToSettingsUpdates,
} from './settingsSync';

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>();
  readonly name: string;
  private listeners = new Set<(event: MessageEvent) => void>();

  constructor(name: string) {
    this.name = name;
    const set = FakeBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    FakeBroadcastChannel.channels.set(name, set);
  }

  addEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.delete(listener);
  }

  postMessage(data: unknown): void {
    for (const peer of FakeBroadcastChannel.channels.get(this.name) ?? []) {
      if (peer === this) continue;
      const event = { data } as MessageEvent;
      for (const listener of peer.listeners) listener(event);
    }
  }

  close(): void {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this);
    this.listeners.clear();
  }
}

describe('settingsSync', () => {
  const originalBc = globalThis.BroadcastChannel;

  afterEach(() => {
    FakeBroadcastChannel.channels.clear();
    globalThis.BroadcastChannel = originalBc;
  });

  it('notifies subscribers when another tab posts a settings update and ignores own senderId', () => {
    globalThis.BroadcastChannel = FakeBroadcastChannel as unknown as typeof BroadcastChannel;
    const onUpdate = vi.fn();
    const unsubscribe = subscribeToSettingsUpdates(onUpdate);

    // Same-module notification shares SENDER_ID, so this tab does not echo back to itself.
    notifySettingsUpdated();
    expect(onUpdate).not.toHaveBeenCalled();

    // Another tab uses a different senderId and triggers the listener.
    const otherTab = new FakeBroadcastChannel(SETTINGS_SYNC_CHANNEL);
    otherTab.postMessage({ type: 'settings-updated', senderId: 'another-tab' });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Unrelated or malformed payloads are ignored.
    otherTab.postMessage({ type: 'other', senderId: 'another-tab' });
    otherTab.postMessage(null);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    unsubscribe();
    otherTab.postMessage({ type: 'settings-updated', senderId: 'another-tab' });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    otherTab.close();
  });

  it('is a safe no-op when BroadcastChannel is unavailable', () => {
    // @ts-expect-error simulating environments without BroadcastChannel
    globalThis.BroadcastChannel = undefined;
    const onUpdate = vi.fn();
    const unsubscribe = subscribeToSettingsUpdates(onUpdate);
    expect(() => notifySettingsUpdated()).not.toThrow();
    expect(() => unsubscribe()).not.toThrow();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('reconciles a peer snapshot with unsaved local edits without dropping either', () => {
    const base = { appLanguage: 'en', theme: 'dark', ai: { temperature: 0.2, model: 'a' } };
    const peer = { appLanguage: 'en', theme: 'light', ai: { temperature: 0.9, model: 'a' } };
    const local = { appLanguage: 'de', theme: 'dark', ai: { temperature: 0.2, model: 'a' } };

    expect(reconcilePeerWithLocalEdits(base, peer, local)).toEqual({
      appLanguage: 'de',
      theme: 'light',
      ai: { temperature: 0.9, model: 'a' },
    });
  });
});
