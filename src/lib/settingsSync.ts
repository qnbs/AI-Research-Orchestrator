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
