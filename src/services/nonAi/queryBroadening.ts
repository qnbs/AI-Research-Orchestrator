/**
 * Wider versions of a PubMed query for topics that find little when every concept
 * is required. Each step says in words what it requires, so a report can show it.
 */

import type { QueryConcept } from './queryConcepts';

export interface QueryStep {
  expression: string;
  /** Empty for the first step, which requires every concept. */
  explanation: string;
}

/** Interchangeable concepts; one of them is enough. */
interface ConceptGroup {
  expression: string;
  label: string;
}

const either = (expressions: readonly string[]): string =>
  expressions.length === 1 ? (expressions[0] as string) : `(${expressions.join(' OR ')})`;

const allOf = (groups: readonly ConceptGroup[]): string =>
  `(${groups.map((group) => group.expression).join(' AND ')})`;

/** "Prebunking and correction of misinformation" names two ways to one goal. */
function groupAlternatives(concepts: readonly QueryConcept[]): ConceptGroup[] {
  const groups: QueryConcept[][] = [];
  for (const concept of concepts) {
    const previous = groups[groups.length - 1];
    if (concept.joinedToPrevious && previous) previous.push(concept);
    else groups.push([concept]);
  }
  return groups.map((group) => ({
    expression: either(group.map(({ clause }) => clause)),
    label: group.map(({ label }) => `"${label}"`).join(' or '),
  }));
}

/** Every way to pick `size` of the groups. */
function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, index) =>
    combinations(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]),
  );
}

/** At least half of the concepts, and never a single one: that would leave the topic. */
const fewestRequired = (count: number): number => Math.max(2, Math.ceil(count / 2));

/** The strict query first, then one step wider at a time. */
export function buildQuerySteps(concepts: readonly QueryConcept[]): QueryStep[] {
  const steps: QueryStep[] = [
    { expression: `(${concepts.map(({ clause }) => clause).join(' AND ')})`, explanation: '' },
  ];
  const groups = groupAlternatives(concepts);
  if (groups.length < concepts.length) {
    const named = groups.filter(({ label }) => label.includes(' or ')).map(({ label }) => label);
    steps.push({ expression: allOf(groups), explanation: `${named.join('; ')} is enough` });
  }
  for (let size = groups.length - 1; size >= fewestRequired(groups.length); size--) {
    steps.push({
      expression: `(${combinations(groups, size).map(allOf).join(' OR ')})`,
      explanation: `any ${size} of these ${groups.length} are enough: ${groups.map(({ label }) => label).join(', ')}`,
    });
  }
  return steps;
}
