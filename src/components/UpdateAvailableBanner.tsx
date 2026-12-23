import { useServiceWorkerUpdate } from '../hooks/useServiceWorkerUpdate';
import { useTranslation } from '../hooks/useTranslation';
import { UiButton } from './ui/UiPrimitives';

/**
 * Shown when a new service worker has installed and is waiting to activate.
 * "Reload" posts SKIP_WAITING to it (see public/sw.js's message listener);
 * the resulting controllerchange reloads the page once (public/register-sw.js).
 */
export function UpdateAvailableBanner() {
  const { t } = useTranslation();
  const { updateAvailable, reload } = useServiceWorkerUpdate();

  if (!updateAvailable) return null;

  return (
    // <output> carries an implicit "status" ARIA role with better native
    // assistive-tech support than role="status" on a plain <div>.
    <output className="flex flex-wrap items-center justify-center gap-3 px-4 py-2 text-sm text-center banner-info">
      <span>{t('sw.update.available')}</span>
      <UiButton onClick={reload} size="sm">
        {t('sw.update.reload')}
      </UiButton>
    </output>
  );
}
