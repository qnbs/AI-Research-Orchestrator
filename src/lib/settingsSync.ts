/**
 * Cross-tab notification channel and monotonic versioning for persisted settings.
 * Every saved or locally edited settings state carries a strictly increasing
 * version number; tabs and pre-run refreshes only adopt snapshots that are newer.
 */
export const SETTINGS_SYNC_CHANNEL = 'aro-settings-sync';

interface SettingsSyncMessage {
  type: 'settings-updated';
  senderId: string;
  version?: number;
}

const SENDER_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

let lastIssuedVersion = 0;

/** Parses a persisted or broadcast version; returns 0 for unversioned or invalid inputs. */
export function parseSettingsVersion(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.trunc(value);
}

/**
 * Issues a strictly increasing settings version across local edits and browser tabs.
 * Scales wall-clock milliseconds by 256 (safe integer until year 3084) while remaining
 * strictly monotonic within the same millisecond or under frozen test timers.
 */
export function nextSettingsVersion(currentVersion = 0): number {
  const wall = Date.now() * 256;
  const floor = Math.max(lastIssuedVersion, parseSettingsVersion(currentVersion));
  const next = wall > floor ? wall : floor + 1;
  lastIssuedVersion = next;
  return next;
}

const isSettingsSyncMessage = (value: unknown): value is SettingsSyncMessage =>
  typeof value === 'object' &&
  value !== null &&
  (value as Partial<SettingsSyncMessage>).type === 'settings-updated' &&
  typeof (value as Partial<SettingsSyncMessage>).senderId === 'string';

/** Tells other open tabs that a versioned settings snapshot was written to IndexedDB. */
export function notifySettingsUpdated(version?: number): void {
  if (typeof BroadcastChannel === 'undefined') return;
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(SETTINGS_SYNC_CHANNEL);
    const parsedVersion = parseSettingsVersion(version);
    const message: SettingsSyncMessage = {
      type: 'settings-updated',
      senderId: SENDER_ID,
      ...(parsedVersion > 0 ? { version: parsedVersion } : {}),
    };
    channel.postMessage(message);
  } catch {
    // Restricted or unavailable BroadcastChannel must never break saving.
  } finally {
    channel?.close();
  }
}

/** Runs `onUpdate` whenever another tab writes settings to IndexedDB. */
export function subscribeToSettingsUpdates(onUpdate: (version?: number) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(SETTINGS_SYNC_CHANNEL);
  } catch {
    return () => {};
  }
  const handleMessage = (event: MessageEvent) => {
    if (!isSettingsSyncMessage(event.data) || event.data.senderId === SENDER_ID) return;
    const parsedVersion = parseSettingsVersion(event.data.version);
    onUpdate(parsedVersion > 0 ? parsedVersion : undefined);
  };
  channel.addEventListener('message', handleMessage);
  return () => {
    channel.removeEventListener('message', handleMessage);
    channel.close();
  };
}
