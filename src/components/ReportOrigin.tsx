import React from 'react';
import { PROVIDER_LABEL_KEYS } from '../i18n/providerLabelKeys';
import { useTranslation } from '../hooks/useTranslation';
import { cleanProvenance } from '../lib/reportProvenance';
import type { ReportGenerationProvenance } from '../types';

const Privacy: React.FC<{
  rules: NonNullable<ReportGenerationProvenance['openRouterPrivacy']>;
}> = ({ rules }) => {
  const { t } = useTranslation();
  const isStrict = rules.dataCollection === 'deny';
  return (
    <>
      {' '}
      {t(isStrict ? 'report.origin.noCollection' : 'report.origin.collection')}
      {rules.zdr && ` ${t('report.origin.zdr')}`}
    </>
  );
};

/** The models that answered or, when no answer named one, the requested model. */
const modelsOf = ({ answeredBy, model }: ReportGenerationProvenance) =>
  answeredBy?.length
    ? ({ text: 'report.origin.answered', model: answeredBy.join(', ') } as const)
    : ({ text: 'report.origin.requested', model: model ?? '' } as const);

/** Says who wrote the report: provider, the models that answered, privacy rules and cost. */
export const ReportOrigin: React.FC<{ provenance?: ReportGenerationProvenance }> = ({
  provenance: stored,
}) => {
  const { t } = useTranslation();
  const provenance = cleanProvenance(stored);
  if (!provenance?.providerId || provenance.providerId === 'heuristic') return null;
  const { providerId, openRouterPrivacy, costUsd } = provenance;
  const { text, model } = modelsOf(provenance);
  // A report from a later version can name a provider this one does not know.
  const providerName = Object.hasOwn(PROVIDER_LABEL_KEYS, providerId)
    ? t(PROVIDER_LABEL_KEYS[providerId])
    : providerId;
  return (
    <p className="mt-2 break-words text-sm text-text-secondary">
      {t(text, { provider: providerName, model })}
      {openRouterPrivacy && <Privacy rules={openRouterPrivacy} />}
      {costUsd !== undefined && (
        <> {t('report.origin.cost', { amount: costUsd === 0 ? '0' : costUsd.toFixed(4) })}</>
      )}
    </p>
  );
};
