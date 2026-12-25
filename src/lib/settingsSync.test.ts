import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SETTINGS_SYNC_CHANNEL,
  nextSettingsVersion,
  notifySettingsUpdated,
  parseSettingsVersion,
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
    vi.useRealTimers();
  });

  it('notifies subscribers when another tab posts a settings update and ignores own senderId', () => {
    globalThis.BroadcastChannel = FakeBroadcastChannel as unknown as typeof BroadcastChannel;
    const onUpdate = vi.fn();
    const unsubscribe = subscribeToSettingsUpdates(onUpdate);

    notifySettingsUpdated(42);
    expect(onUpdate).not.toHaveBeenCalled();

    const otherTab = new FakeBroadcastChannel(SETTINGS_SYNC_CHANNEL);
    otherTab.postMessage({ type: 'settings-updated', senderId: 'another-tab', version: 99 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenLastCalledWith(99);

    otherTab.postMessage({ type: 'other', senderId: 'another-tab' });
    otherTab.postMessage(null);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    unsubscribe();
    otherTab.postMessage({ type: 'settings-updated', senderId: 'another-tab', version: 100 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    otherTab.close();
  });

  it('is a safe no-op when BroadcastChannel is unavailable', () => {
    // @ts-expect-error simulating environments without BroadcastChannel
    globalThis.BroadcastChannel = undefined;
    const onUpdate = vi.fn();
    const unsubscribe = subscribeToSettingsUpdates(onUpdate);
    expect(() => notifySettingsUpdated(10)).not.toThrow();
    expect(() => unsubscribe()).not.toThrow();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('issues strictly increasing versions even under frozen timers and sanitizes invalid versions', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T12:00:00Z'));

    const v1 = nextSettingsVersion(0);
    const v2 = nextSettingsVersion(v1);
    const v3 = nextSettingsVersion(0);
    expect(v1).toBeGreaterThan(0);
    expect(v2).toBeGreaterThan(v1);
    expect(v3).toBeGreaterThan(v2);

    expect(parseSettingsVersion(undefined)).toBe(0);
    expect(parseSettingsVersion('bad')).toBe(0);
    expect(parseSettingsVersion(-5)).toBe(0);
    expect(parseSettingsVersion(Number.NaN)).toBe(0);
    expect(parseSettingsVersion(12.9)).toBe(12);
  });
});
