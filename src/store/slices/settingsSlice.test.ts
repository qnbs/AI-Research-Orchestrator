import { describe, it, expect } from 'vitest';
import settingsReducer, {
  receiveSettings,
  setSettings,
  updateSettings,
  resetSettings,
  defaultSettings,
  isDeveloperToolsEnabled,
} from './settingsSlice';

describe('settingsSlice', () => {
  it('setSettings replaces state', () => {
    const next = { ...defaultSettings, appLanguage: 'de' as const };
    const s = settingsReducer(undefined, setSettings(next));
    expect(s.data.appLanguage).toBe('de');
    expect(s.isLoading).toBe(false);
  });

  it('updateSettings deep-merges nested objects', () => {
    const s0 = settingsReducer(undefined, setSettings(defaultSettings));
    const s1 = settingsReducer(
      s0,
      updateSettings({ ai: { ...defaultSettings.ai, temperature: 0.9 } }),
    );
    expect(s1.data.ai.temperature).toBe(0.9);
    expect(s1.data.ai.model).toBe(defaultSettings.ai.model);
  });

  it('resetSettings restores defaults', () => {
    const s0 = settingsReducer(undefined, updateSettings({ theme: 'matrix' }));
    const s1 = settingsReducer(s0, resetSettings());
    expect(s1.data.theme).toBe(defaultSettings.theme);
  });

  it('developerMode defaults to false', () => {
    expect(defaultSettings.developerMode).toBe(false);
  });

  it('isDeveloperToolsEnabled is true only when developerMode is set', () => {
    expect(isDeveloperToolsEnabled(undefined)).toBe(false);
    expect(isDeveloperToolsEnabled(null)).toBe(false);
    expect(isDeveloperToolsEnabled(defaultSettings)).toBe(false);
    expect(isDeveloperToolsEnabled({ ...defaultSettings, developerMode: true })).toBe(true);
  });

  it('receiveSettings adopts strictly newer versions and ignores equal or older versions', () => {
    const s1 = settingsReducer(undefined, updateSettings({ appLanguage: 'de' }));
    const v1 = s1.version ?? 0;
    expect(v1).toBeGreaterThan(0);

    const stale = settingsReducer(
      s1,
      receiveSettings({ settings: { ...defaultSettings, appLanguage: 'en' }, version: v1 }),
    );
    expect(stale.data.appLanguage).toBe('de');
    expect(stale.version).toBe(v1);

    const unversioned = settingsReducer(
      s1,
      receiveSettings({ settings: { ...defaultSettings, appLanguage: 'en' }, version: 0 }),
    );
    expect(unversioned.data.appLanguage).toBe('de');

    const newerVersion = v1 + 100;
    const newer = settingsReducer(
      s1,
      receiveSettings({
        settings: { ...defaultSettings, appLanguage: 'en', theme: 'light' },
        version: newerVersion,
      }),
    );
    expect(newer.data.appLanguage).toBe('en');
    expect(newer.data.theme).toBe('light');
    expect(newer.version).toBe(newerVersion);
  });
});
