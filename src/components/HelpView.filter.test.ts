import { describe, expect, it } from 'vitest';
import { resolveTranslation } from '../i18n/translate';
import { filterHelpTopics, getTextFromReactNode } from './HelpView';
import { getFaqItems, type HelpTopic } from './help/helpContent';

const topics: HelpTopic[] = [
  {
    title: 'Using the Orchestrator',
    keywords: 'workflow agents review',
    content: 'Plan a large PubMed synthesis.',
  },
  {
    title: 'Knowledge Base',
    keywords: 'library storage',
    content: 'Saved articles stay in IndexedDB through Dexie.',
  },
  {
    title: 'Author Hub',
    keywords: 'researcher profile',
    content: 'Map collaborations and publication themes.',
  },
];

describe('filterHelpTopics', () => {
  it.each([
    ['en', 'blank page', 'Keep IndexedDB intact', 'verify backups'],
    ['de', 'leeren Seite', 'Behalten Sie IndexedDB bei', 'Sicherungskopien'],
  ] as const)('finds safe recovery steps in %s', (lang, query, warning, backup) => {
    const items = getFaqItems((key) => resolveTranslation(lang, key));
    const [recovery] = filterHelpTopics(items, query);
    expect(filterHelpTopics(items, 'service worker')).toContain(recovery);
    const text = getTextFromReactNode(recovery.content);
    expect(text).toContain(warning);
    expect(text).toContain(backup);
  });

  it('includes numeric content and omits hidden values in search text', () => {
    expect(getTextFromReactNode(['Study ', 0, false, null, 2n])).toBe('Study 02');
  });

  it('matches guide topics case-insensitively by title, keywords, and content text', () => {
    expect(filterHelpTopics(topics, 'orchestrator')).toEqual([topics[0]]);
    expect(filterHelpTopics(topics, 'AGENTS')).toEqual([topics[0]]);
    expect(filterHelpTopics(topics, 'indexeddb')).toEqual([topics[1]]);
  });

  it('matches German glossary aliases via localized keywords', () => {
    const heuristic: HelpTopic = {
      title: 'Heuristikmodus',
      keywords: 'heuristik heuristikmodus offline kein schlüssel bm25',
      content: 'Lokale Engine.',
    };
    expect(filterHelpTopics([heuristic], 'kein schlüssel')).toEqual([heuristic]);
  });

  it('returns all topics for an empty or whitespace-only search term', () => {
    expect(filterHelpTopics(topics, '   ')).toBe(topics);
  });
});
