import React from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { EmptyState } from './EmptyState';

export const Welcome: React.FC<{ onFocusTopic?: () => void }> = ({ onFocusTopic }) => {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('welcome.title')}
      message={t('welcome.body')}
      footnote={t('welcome.footnote')}
      action={
        onFocusTopic
          ? {
              text: t('welcome.cta'),
              onClick: onFocusTopic,
            }
          : undefined
      }
    />
  );
};
