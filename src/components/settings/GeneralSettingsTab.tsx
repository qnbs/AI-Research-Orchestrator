import React from 'react';
import { useSettingsView } from './SettingsViewContext';
import { SettingCard } from '../SettingCard';
import { Toggle } from '../Toggle';
import { Tooltip } from '../Tooltip';
import { GlobeAltIcon } from '../icons/GlobeAltIcon';
import { SunIcon } from '../icons/SunIcon';
import { MoonIcon } from '../icons/MoonIcon';
import { InfoIcon } from '../icons/InfoIcon';
import { InstallIcon } from '../icons/InstallIcon';
import { CheckCircleIcon } from '../icons/CheckCircleIcon';
import { BellIcon } from '../icons/BellIcon';
import { CogIcon } from '../icons/CogIcon';
import { BugAntIcon } from '../icons/BugAntIcon';
import { AppBrandMark } from '../AppBrandMark';
import { BRAND_APP_NAME } from '../../lib/brand';
import type { Settings } from '../../types';

type Lang = Settings['appLanguage'];

const LanguageOptionButton: React.FC<{
  lang: Lang;
  badge: string;
  badgeClass: string;
  labelKey: 'settings.language.en' | 'settings.language.de';
  hintKey: 'settings.language.en_hint' | 'settings.language.de_hint';
}> = ({ lang, badge, badgeClass, labelKey, hintKey }) => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  const selected = tempSettings.appLanguage === lang;
  return (
    <button
      type="button"
      onClick={() => setTempSettings((s) => ({ ...s, appLanguage: lang }))}
      className={`flex-1 p-3 rounded-lg border-2 transition-all flex items-center gap-3 ${selected ? 'border-brand-accent bg-brand-accent/5' : 'border-border hover:border-brand-accent/50'}`}
    >
      <span
        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${badgeClass}`}
      >
        {badge}
      </span>
      <span className="text-left">
        <span className="block font-medium text-text-primary">{t(labelKey)}</span>
        <span className="block text-xs text-text-secondary">{t(hintKey)}</span>
      </span>
    </button>
  );
};

const LanguageSettingsCard: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <SettingCard
      icon={<GlobeAltIcon className="w-6 h-6 text-brand-accent" />}
      title={t('settings.language')}
      description={t('settings.language.desc')}
    >
      <div className="flex flex-col sm:flex-row gap-4">
        <LanguageOptionButton
          lang="en"
          badge="EN"
          badgeClass="bg-blue-100 text-blue-800"
          labelKey="settings.language.en"
          hintKey="settings.language.en_hint"
        />
        <LanguageOptionButton
          lang="de"
          badge="DE"
          badgeClass="bg-yellow-100 text-yellow-800"
          labelKey="settings.language.de"
          hintKey="settings.language.de_hint"
        />
      </div>
    </SettingCard>
  );
};

const CustomColorField: React.FC<{ colorType: 'primary' | 'secondary' | 'accent' }> = ({
  colorType,
}) => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  const colorLabel = t(`settings.appearance.color.${colorType}`);
  const setColor = (value: string) =>
    setTempSettings((s) => ({
      ...s,
      appearance: {
        ...s.appearance,
        customColors: { ...s.appearance.customColors, [colorType]: value },
      },
    }));

  return (
    <label className="block text-sm font-medium text-text-primary">
      {colorLabel}
      <span className="mt-1 flex items-center gap-2 p-1.5 border border-border rounded-md bg-surface">
        <input
          type="color"
          id={`color-${colorType}`}
          value={tempSettings.appearance.customColors[colorType]}
          onChange={(e) => setColor(e.target.value)}
          className="w-8 h-8 p-0 border-none rounded cursor-pointer bg-transparent"
          aria-label={t('settings.appearance.color.picker_aria', { color: colorLabel })}
        />
        <input
          type="text"
          value={tempSettings.appearance.customColors[colorType]}
          onChange={(e) => setColor(e.target.value)}
          className="block w-full bg-transparent border-none focus-ring-aa sm:text-sm font-mono"
          aria-label={t('settings.appearance.color.hex_aria', { color: colorLabel })}
        />
      </span>
    </label>
  );
};

const ThemePicker: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  const themes = [
    {
      id: 'light' as const,
      aria: t('settings.theme.light_aria'),
      label: t('settings.theme.light'),
      preview: (
        <span className="w-20 h-12 bg-[#eef3f7] rounded-md flex items-center justify-center border border-border">
          <SunIcon className="h-6 w-6 text-warning" />
        </span>
      ),
    },
    {
      id: 'dark' as const,
      aria: t('settings.theme.dark_aria'),
      label: t('settings.theme.dark'),
      preview: (
        <span className="w-20 h-12 bg-[#070b12] rounded-md flex items-center justify-center border border-border">
          <MoonIcon className="h-6 w-6 text-brand-accent" />
        </span>
      ),
    },
    {
      id: 'matrix' as const,
      aria: t('settings.theme.matrix_aria'),
      label: t('settings.theme.matrix'),
      preview: (
        <span className="w-20 h-12 bg-[#020805] rounded-md flex items-center justify-center border border-success/40">
          <span className="text-success font-mono text-xs font-semibold">
            {t('settings.theme.matrix').toUpperCase()}
          </span>
        </span>
      ),
    },
  ];

  return (
    <div className="flex items-center flex-wrap gap-2">
      {themes.map((theme) => (
        <button
          key={theme.id}
          type="button"
          onClick={() => setTempSettings((s) => ({ ...s, theme: theme.id }))}
          className={`p-2 rounded-lg border-2 ${tempSettings.theme === theme.id ? 'border-brand-accent' : 'border-transparent'}`}
          aria-label={theme.aria}
        >
          {theme.preview}
          <span className="text-sm mt-1 block text-text-primary">{theme.label}</span>
        </button>
      ))}
    </div>
  );
};

const DensityPicker: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  const setDensity = (density: Settings['appearance']['density']) =>
    setTempSettings((s) => ({ ...s, appearance: { ...s.appearance, density } }));

  return (
    <div className="pt-4 mt-4 border-t border-border">
      <div className="flex items-center gap-2 mb-2">
        <span className="block text-sm font-medium text-text-primary">
          {t('settings.appearance.density')}
        </span>
        <Tooltip content={t('settings.appearance.density_tooltip')}>
          <InfoIcon className="h-4 w-4 text-text-secondary cursor-help" />
        </Tooltip>
      </div>
      <div
        className="flex w-full max-w-xs bg-surface p-1 rounded-lg border border-border"
        role="group"
        aria-label={t('settings.appearance.density')}
      >
        <button
          type="button"
          onClick={() => setDensity('comfortable')}
          aria-pressed={tempSettings.appearance.density === 'comfortable'}
          className={`w-1/2 p-1.5 rounded-md text-sm font-medium transition-colors ${tempSettings.appearance.density === 'comfortable' ? 'bg-brand-accent text-brand-text-on-accent' : 'text-text-secondary hover:bg-surface-hover'}`}
        >
          {t('settings.appearance.density.comfortable')}
        </button>
        <button
          type="button"
          onClick={() => setDensity('compact')}
          aria-pressed={tempSettings.appearance.density === 'compact'}
          className={`w-1/2 p-1.5 rounded-md text-sm font-medium transition-colors ${tempSettings.appearance.density === 'compact' ? 'bg-brand-accent text-brand-text-on-accent' : 'text-text-secondary hover:bg-surface-hover'}`}
        >
          {t('settings.appearance.density.compact')}
        </button>
      </div>
    </div>
  );
};

const FontFamilyPicker: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <div className="pt-4 mt-4 border-t border-border">
      <label htmlFor="font-family" className="block text-sm font-medium text-text-primary mb-2">
        {t('settings.font.label')}
      </label>
      <select
        id="font-family"
        value={tempSettings.appearance.fontFamily}
        onChange={(e) =>
          setTempSettings((s) => ({
            ...s,
            appearance: {
              ...s.appearance,
              fontFamily: e.target.value as Settings['appearance']['fontFamily'],
            },
          }))
        }
        className="block w-full max-w-xs bg-input-bg border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-2 focus:ring-brand-accent"
      >
        <option value="Figtree">{t('settings.font.figtree')}</option>
        <option value="Sora">{t('settings.font.sora')}</option>
        <option value="Editorial Serif">{t('settings.font.editorial_serif')}</option>
        <option value="JetBrains Mono">{t('settings.font.jetbrains')}</option>
        <option value="IBM Plex Sans">{t('settings.font.ibm_plex')}</option>
        <option value="Inter">{t('settings.font.legacy_inter')}</option>
      </select>
    </div>
  );
};

const CustomColorsSection: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <div className="pt-4 mt-4 border-t border-border">
      <Toggle
        checked={tempSettings.appearance.customColors.enabled}
        onChange={(checked) =>
          setTempSettings((s) => ({
            ...s,
            appearance: {
              ...s.appearance,
              customColors: { ...s.appearance.customColors, enabled: checked },
            },
          }))
        }
      >
        {t('settings.appearance.custom_colors')}
      </Toggle>
      {tempSettings.appearance.customColors.enabled ? (
        <div
          className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 animate-fadeIn"
          style={{ animationDuration: '300ms' }}
        >
          {(['primary', 'secondary', 'accent'] as const).map((colorType) => (
            <CustomColorField key={colorType} colorType={colorType} />
          ))}
        </div>
      ) : null}
    </div>
  );
};

const AppearanceSettingsCard: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <SettingCard
      icon={<SunIcon className="w-6 h-6 text-accent-amber" />}
      title={t('settings.appearance')}
      description={t('settings.appearance.desc')}
    >
      <ThemePicker />
      <DensityPicker />
      <FontFamilyPicker />
      <CustomColorsSection />
    </SettingCard>
  );
};

const PwaBrandPreview: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <div className="flex items-center gap-4 mb-4 p-4 rounded-lg border border-border bg-background/50">
      <AppBrandMark size="md" showEmoji aria-label={BRAND_APP_NAME} />
      <div className="text-left">
        <p className="font-semibold text-text-primary">{BRAND_APP_NAME}</p>
        <p className="text-xs text-text-secondary">{t('settings.pwa.brand_status')}</p>
      </div>
    </div>
  );
};

const PwaInstalledBody: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <div className="flex items-center gap-3 text-green-400 font-medium">
      <CheckCircleIcon className="h-6 w-6" />
      <span>{t('settings.pwa.installed')}</span>
    </div>
  );
};

const PwaInstallPromptBody: React.FC = () => {
  const { handleInstallPwa, t } = useSettingsView();
  return (
    <div>
      <button
        type="button"
        onClick={handleInstallPwa}
        className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-brand-text-on-accent bg-brand-accent hover:bg-opacity-90"
      >
        <InstallIcon className="h-5 w-5 mr-2" />
        {t('settings.pwa.install_cta')}
      </button>
      <p className="text-xs text-text-secondary mt-2">{t('settings.pwa.install_hint')}</p>
    </div>
  );
};

const PwaUnavailableBody: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <div className="flex items-center gap-3 text-text-secondary text-sm">
      <InfoIcon className="h-5 w-5 flex-shrink-0" />
      <span>{t('settings.pwa.install_unavailable')}</span>
    </div>
  );
};

const PwaSettingsCard: React.FC = () => {
  const { isPwaInstalled, installPromptEvent, t } = useSettingsView();
  const body = isPwaInstalled ? (
    <PwaInstalledBody />
  ) : installPromptEvent ? (
    <PwaInstallPromptBody />
  ) : (
    <PwaUnavailableBody />
  );

  return (
    <SettingCard
      icon={<InstallIcon className="w-6 h-6 text-brand-accent" />}
      title={t('settings.pwa.title')}
      description={t('settings.pwa.desc')}
    >
      <PwaBrandPreview />
      {body}
    </SettingCard>
  );
};

const NotificationPositionField: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <label htmlFor="notif-pos" className="block text-sm font-medium text-text-primary mb-1">
      {t('settings.notifications.position')}
      <select
        id="notif-pos"
        value={tempSettings.notifications.position}
        onChange={(e) =>
          setTempSettings((s) => ({
            ...s,
            notifications: {
              ...s.notifications,
              position: e.target.value as Settings['notifications']['position'],
            },
          }))
        }
        className="mt-1 block w-full bg-input-bg border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-2 focus:ring-brand-accent"
      >
        <option value="bottom-right">{t('settings.notifications.position.bottom_right')}</option>
        <option value="bottom-left">{t('settings.notifications.position.bottom_left')}</option>
        <option value="top-right">{t('settings.notifications.position.top_right')}</option>
        <option value="top-left">{t('settings.notifications.position.top_left')}</option>
      </select>
    </label>
  );
};

const NotificationDurationField: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <label htmlFor="notif-dur" className="block text-sm font-medium text-text-primary mb-1">
      {t('settings.notifications.duration')}
      <input
        type="number"
        id="notif-dur"
        step="500"
        min="1000"
        value={tempSettings.notifications.duration}
        onChange={(e) =>
          setTempSettings((s) => ({
            ...s,
            notifications: { ...s.notifications, duration: parseInt(e.target.value, 10) },
          }))
        }
        className="mt-1 block w-full bg-input-bg border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-2 focus:ring-brand-accent"
      />
    </label>
  );
};

const NotificationsSettingsCard: React.FC = () => {
  const { t } = useSettingsView();
  return (
    <SettingCard
      icon={<BellIcon className="w-6 h-6 text-accent-cyan" />}
      title={t('settings.notifications.title')}
      description={t('settings.notifications.desc')}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <NotificationPositionField />
        <NotificationDurationField />
      </div>
    </SettingCard>
  );
};

const PerformanceSettingsCard: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <SettingCard
      icon={<CogIcon className="w-6 h-6 text-text-secondary" />}
      title={t('settings.performance.title')}
      description={t('settings.performance.desc')}
    >
      <Toggle
        checked={tempSettings.performance.enableAnimations}
        onChange={(checked) =>
          setTempSettings((s) => ({
            ...s,
            performance: { ...s.performance, enableAnimations: checked },
          }))
        }
      >
        {t('settings.performance.enable_animations')}
      </Toggle>
    </SettingCard>
  );
};

const DeveloperModeSettingsCard: React.FC = () => {
  const { tempSettings, setTempSettings, t } = useSettingsView();
  return (
    <SettingCard
      icon={<BugAntIcon className="w-6 h-6 text-text-secondary" />}
      title={t('settings.developerMode.title')}
      description={t('settings.developerMode.desc')}
    >
      <Toggle
        checked={tempSettings.developerMode}
        onChange={(checked) => setTempSettings((s) => ({ ...s, developerMode: checked }))}
      >
        {t('settings.developerMode.toggle')}
      </Toggle>
    </SettingCard>
  );
};

export const GeneralSettingsTab: React.FC = () => (
  <div className="space-y-8">
    <LanguageSettingsCard />
    <AppearanceSettingsCard />
    <PwaSettingsCard />
    <NotificationsSettingsCard />
    <PerformanceSettingsCard />
    <DeveloperModeSettingsCard />
  </div>
);
