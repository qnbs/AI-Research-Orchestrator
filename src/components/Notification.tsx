import React, { useEffect, useState } from 'react';
import { XIcon } from './icons/XIcon';
import { CheckCircleIcon } from './icons/CheckCircleIcon';
import { InfoIcon } from './icons/InfoIcon';
import { useTranslation } from '../hooks/useTranslation';

interface NotificationProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  duration: number;
}

/** On phones the navigation covers the bottom edge (4rem and the safe area). */
const ABOVE_BOTTOM_NAV = 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5';

export const Notification: React.FC<NotificationProps> = ({
  message,
  type,
  onClose,
  position,
  duration,
}) => {
  const { t } = useTranslation();
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setExiting(true);
      setTimeout(onClose, 300); // Wait for exit animation
    }, duration - 300); // Start exit animation slightly before timeout

    return () => clearTimeout(timer);
  }, [onClose, duration]);

  const handleClose = () => {
    setExiting(true);
    setTimeout(onClose, 300);
  };

  const positionClasses = {
    'bottom-right': `${ABOVE_BOTTOM_NAV} md:right-5`,
    'bottom-left': `${ABOVE_BOTTOM_NAV} md:left-5`,
    'top-right': 'top-5 md:right-5',
    'top-left': 'top-5 md:left-5',
  };

  const baseClasses = `print:hidden fixed inset-x-4 md:inset-x-auto md:w-full md:max-w-sm p-4 bg-surface rounded-lg shadow-2xl border flex items-center z-50 transition-all duration-300 ease-in-out ${positionClasses[position]}`;

  const typeClasses =
    type === 'success'
      ? { frame: 'border-success', icon: 'text-success' }
      : { frame: 'border-danger', icon: 'text-danger' };

  const animationClasses = exiting ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0';

  const Icon = type === 'success' ? CheckCircleIcon : InfoIcon;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${baseClasses} ${typeClasses.frame} ${animationClasses}`}
    >
      <Icon className={`h-6 w-6 mr-3 flex-shrink-0 ${typeClasses.icon}`} />
      <p className="flex-grow text-sm font-medium text-text-primary">{message}</p>
      <button
        type="button"
        onClick={handleClose}
        className="ml-4 p-1 rounded-full hover:bg-surface-hover"
        aria-label={t('chrome.notification.close')}
      >
        <XIcon className="h-5 w-5" />
      </button>
    </div>
  );
};
