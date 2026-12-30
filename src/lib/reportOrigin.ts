/** One English line for exports: who produced a report, with which model and privacy rule. */
import { AI_PROVIDERS } from '../services/providers/provider';
import type { AIProviderSelection } from '../services/providers/types';
import { cleanProvenance } from './reportProvenance';
import type { ReportGenerationProvenance } from '../types';

/** A report from a later version can name a provider this one does not know. */
const providerName = (id: AIProviderSelection): string =>
  Object.hasOwn(AI_PROVIDERS, id) ? AI_PROVIDERS[id].label : id;

function describeModel({ answeredBy, model }: ReportGenerationProvenance): string | undefined {
  const answered = answeredBy?.filter(Boolean).join(', ');
  if (answered) return `answered by: ${answered}`;
  return model && `requested model: ${model}`;
}

function describePrivacy(
  rule: ReportGenerationProvenance['openRouterPrivacy'],
): Array<string | undefined> {
  if (!rule) return [];
  return [
    rule.dataCollection === 'deny'
      ? 'privacy: only providers that do not collect prompts'
      : 'privacy: providers were allowed to collect prompts',
    rule.zdr ? 'only providers without storage' : undefined,
  ];
}

const describeCost = (costUsd: number | undefined): string | undefined =>
  costUsd === undefined ? undefined : `reported cost: $${costUsd === 0 ? 0 : costUsd.toFixed(4)}`;

export function describeReportOrigin(
  stored: ReportGenerationProvenance | undefined,
): string | undefined {
  const provenance = cleanProvenance(stored);
  if (!provenance?.providerId) return undefined;
  if (provenance.providerId === 'heuristic') return 'Local heuristics, no AI model';
  return [
    providerName(provenance.providerId),
    describeModel(provenance),
    ...describePrivacy(provenance.openRouterPrivacy),
    describeCost(provenance.costUsd),
  ]
    .filter(Boolean)
    .join('; ');
}
