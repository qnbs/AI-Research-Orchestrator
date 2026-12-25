/**
 * Cross-tab notification channel for persisted settings.
 * Tabs signal that IndexedDB has a newer snapshot; listeners read back from
 * IndexedDB so out-of-order messages cannot overwrite newer state.
 */
export const SETTINGS_SYNC_CHANNEL = 'aro-settings-sync';

interface SettingsSyncMessage {
  type: 'settings-updated';
  senderId: string;
}

const SENDER_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const isSettingsSyncMessage = (value: unknown): value is SettingsSyncMessage =>
  typeof value === 'object' &&
  value !== null &&
  (value as Partial<SettingsSyncMessage>).type === 'settings-updated' &&
  typeof (value as Partial<SettingsSyncMessage>).senderId === 'string';

/** Tells other open tabs that a settings snapshot was written to IndexedDB. */
export function notifySettingsUpdated(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(SETTINGS_SYNC_CHANNEL);
    const message: SettingsSyncMessage = {
      type: 'settings-updated',
      senderId: SENDER_ID,
    };
    channel.postMessage(message);
  } catch {
    // Restricted or unavailable BroadcastChannel must never break saving.
  } finally {
    channel?.close();
  }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valuesEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => valuesEqual(item, b[index]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return keysA.length === keysB.length && keysA.every((k) => k in b && valuesEqual(a[k], b[k]));
  }
  return false;
};

/**
 * Reconciles a peer snapshot with unsaved local edits after a failed local save:
 * keeps fields changed locally since `base` and adopts peer values elsewhere.
 */
export function reconcilePeerWithLocalEdits<T>(base: T, peer: T, local: T): T {
  if (valuesEqual(local, base)) return peer;
  if (isPlainObject(base) && isPlainObject(peer) && isPlainObject(local)) {
    const merged: Record<string, unknown> = { ...peer };
    const keys = new Set([...Object.keys(base), ...Object.keys(peer), ...Object.keys(local)]);
    for (const key of keys) {
      if (!(key in local)) continue;
      if (key in base && key in peer) {
        merged[key] = reconcilePeerWithLocalEdits(base[key], peer[key], local[key]);
      } else if (!valuesEqual(local[key], base[key])) {
        merged[key] = local[key];
      }
    }
    return merged as T;
  }
  return local;
}

/** Runs `onUpdate` whenever another tab writes settings to IndexedDB. */
export function subscribeToSettingsUpdates(onUpdate: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(SETTINGS_SYNC_CHANNEL);
  } catch {
    return () => {};
  }
  const handleMessage = (event: MessageEvent) => {
    if (!isSettingsSyncMessage(event.data) || event.data.senderId === SENDER_ID) return;
    onUpdate();
  };
  channel.addEventListener('message', handleMessage);
  return () => {
    channel.removeEventListener('message', handleMessage);
    channel.close();
  };
}
