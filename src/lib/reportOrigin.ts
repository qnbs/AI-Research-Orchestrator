/** One English line for exports: who produced a report, with which model and privacy rule. */
import { getProviderMeta } from '../services/providers/provider';
import type { ReportGenerationProvenance } from '../types';

export function describeReportOrigin(
  provenance: ReportGenerationProvenance | undefined,
): string | undefined {
  if (!provenance?.providerId) return undefined;
  const { providerId, model, answeredBy, openRouterPrivacy, costUsd } = provenance;
  if (providerId === 'heuristic') return 'Local heuristics, no AI model';
  const parts = [getProviderMeta(providerId).label];
  if (answeredBy?.length) parts.push(`answered by: ${answeredBy.join(', ')}`);
  else if (model) parts.push(`requested model: ${model}`);
  if (openRouterPrivacy) {
    const { dataCollection, zdr } = openRouterPrivacy;
    parts.push(
      dataCollection === 'deny'
        ? 'privacy: only providers that do not collect prompts'
        : 'privacy: providers were allowed to collect prompts',
    );
    if (zdr) parts.push('only providers without storage');
  }
  if (costUsd !== undefined)
    parts.push(`reported cost: $${costUsd === 0 ? 0 : costUsd.toFixed(4)}`);
  return parts.join('; ');
}
