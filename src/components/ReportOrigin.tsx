import React from 'react';
import { PROVIDER_LABEL_KEYS } from '../i18n/providerLabelKeys';
import { useTranslation } from '../hooks/useTranslation';
import type { ReportGenerationProvenance } from '../types';

/** Says who wrote the report: provider, the models that answered, privacy rules and cost. */
export const ReportOrigin: React.FC<{ provenance?: ReportGenerationProvenance }> = ({
  provenance,
}) => {
  const { t } = useTranslation();
  if (!provenance?.providerId || provenance.providerId === 'heuristic') return null;
  const { providerId, model, answeredBy, openRouterPrivacy, costUsd } = provenance;
  const models = answeredBy?.length ? answeredBy : model ? [model] : [];
  return (
    <p className="mt-2 break-words text-sm text-text-secondary">
      {t(answeredBy?.length ? 'report.origin.answered' : 'report.origin.requested', {
        provider: t(PROVIDER_LABEL_KEYS[providerId]),
        model: models.join(', '),
      })}
      {openRouterPrivacy && (
        <>
          {' '}
          {t(
            openRouterPrivacy.dataCollection === 'deny'
              ? 'report.origin.noCollection'
              : 'report.origin.collection',
          )}
          {openRouterPrivacy.zdr && ` ${t('report.origin.zdr')}`}
        </>
      )}
      {costUsd !== undefined && (
        <> {t('report.origin.cost', { amount: costUsd === 0 ? '0' : costUsd.toFixed(4) })}</>
      )}
    </p>
  );
};
