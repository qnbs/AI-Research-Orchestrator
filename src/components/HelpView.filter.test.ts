import { describe, expect, it } from 'vitest';
import { resolveTranslation } from '../i18n/translate';
import { filterHelpSections, filterHelpTopics, getTextFromReactNode } from './HelpView';
import { getFaqItems, getGlossaryItems, getGuideTopics, type HelpTopic } from './help/helpContent';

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
    ['en', 'blank page', 'Keep IndexedDB intact', 'verify backups', 'Cache Storage'],
    ['de', 'leeren Seite', 'Behalten Sie IndexedDB bei', 'Sicherungskopien', 'Cache-Storage'],
  ] as const)('finds safe recovery steps in %s', (lang, query, warning, backup, cacheStep) => {
    const items = getFaqItems((key) => resolveTranslation(lang, key));
    const [recovery] = filterHelpTopics(items, query);
    expect(filterHelpTopics(items, 'service worker')).toContain(recovery);
    const text = getTextFromReactNode(recovery.content);
    expect(text).toContain(warning);
    expect(text).toContain(backup);
    expect(text).toContain(cacheStep);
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

describe('filterHelpSections', () => {
  it.each([
    ['en', 'blank page', 'Keep IndexedDB intact'],
    ['de', 'leeren Seite', 'Behalten Sie IndexedDB bei'],
  ] as const)('finds FAQ recovery across combined sections in %s', (lang, query, warning) => {
    const t = (key: string) => resolveTranslation(lang, key);
    const groups = [
      { id: 'guide' as const, items: getGuideTopics(t) },
      { id: 'faq' as const, items: getFaqItems(t) },
      { id: 'glossary' as const, items: getGlossaryItems(t) },
    ];
    const results = filterHelpSections(groups, query);
    expect(results.map((group) => group.id)).toEqual(['faq']);
    expect(getTextFromReactNode(results[0].items[0].content)).toContain(warning);
  });

  it('returns an empty list when no section matches', () => {
    const t = (key: string) => resolveTranslation('en', key);
    const groups = [
      { id: 'guide' as const, items: getGuideTopics(t) },
      { id: 'faq' as const, items: getFaqItems(t) },
      { id: 'glossary' as const, items: getGlossaryItems(t) },
    ];
    expect(filterHelpSections(groups, 'zzzz-nonexistent-query')).toEqual([]);
  });
});
