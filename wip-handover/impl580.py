import os,sys
R=os.path.expanduser('~/aro-worktrees/openrouter/')
def rd(p): return open(R+p).read()
def wr(p,s): open(R+p,'w').write(s)
def sub(s,a,b,n=1):
    assert s.count(a)==n,(s.count(a),a); return s.replace(a,b)
if sys.argv[1]=='tests':
    p='src/lib/knowledgeBaseDedup.test.ts'; s=rd(p)
    s=sub(s,"describe('pickCanonicalArticle', () => {\n",'''const unrated = (pmid: string): RankedArticle => ({
  ...makeArticle(pmid, 0),
  relevanceScale: 'none',
});

describe('articles that were never rated', () => {
  it('lose against every rating, also against 0 and in any order', () => {
    const rated = makeArticle('1', 0);
    expect(pickCanonicalArticle([unrated('1'), rated])).toBe(rated);
    expect(pickCanonicalArticle([rated, unrated('1')])).toBe(rated);
  });

  it('survive pruning, so that a partial report is not deleted', () => {
    const entries = [makeResearchEntry('partial', [unrated('1'), unrated('2')])];
    expect(buildResearchPrunePlan(entries, 20)).toEqual({
      updates: [],
      deleteEntryIds: [],
      pruneCount: 0,
    });
  });

  it('take over the score together with its meaning', () => {
    const entries = [
      makeResearchEntry('partial', [unrated('1')]),
      makeResearchEntry('full', [makeArticle('1', 85)]),
    ];
    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates(entries);
    expect(harmonizedCopies).toBe(1);
    expect(updates[0].id).toBe('partial');
    expect(updates[0].changes.articles?.[0].relevanceScore).toBe(85);
    expect(updates[0].changes.articles?.[0].relevanceScale).toBeUndefined();
  });

  it('are also repaired when only the meaning differs', () => {
    const entries = [
      makeResearchEntry('partial', [unrated('1')]),
      makeResearchEntry('full', [makeArticle('1', 0)]),
    ];
    const { updates } = buildHarmonizeDuplicateUpdates(entries);
    expect(updates.map(({ id }) => id)).toEqual(['partial']);
  });
});

describe('pickCanonicalArticle', () => {
''')
    wr(p,s)
    p='src/lib/reportOrigin.test.ts'; s=rd(p)
    s=sub(s,"  it('names local heuristics and stays","""  it('survives damaged details and never names a wrong provider', () => {
    const damaged = { providerId: 'future-ai', answeredBy: 'x/y', costUsd: null };
    expect(describeReportOrigin(provenance(damaged as never))).toBe(
      'future-ai; requested model: openrouter/free',
    );
    expect(describeReportOrigin(provenance({ costUsd: '1' } as never))).not.toContain('cost');
  });

  it('names local heuristics and stays""")
    wr(p,s)
else:
    p='src/lib/relevanceScore.ts'; s=rd(p)
    s=sub(s,"export type RelevanceBand =",'''import type { RankedArticle } from '../types';

type Rated = Pick<RankedArticle, 'relevanceScore' | 'relevanceScale'>;

export const isRated = ({ relevanceScale }: Rated): boolean => relevanceScale !== 'none';

/** The score for comparing and sorting: an article that was never rated is below every rating. */
export const comparableScore = (article: Rated): number =>
  isRated(article) ? article.relevanceScore : -1;

export type RelevanceBand =''')
    wr(p,s)
    p='src/lib/knowledgeBaseDedup.ts'; s=rd(p)
    s=sub(s,"import { canonicalArticleKey","import { comparableScore, isRated } from './relevanceScore';\nimport { canonicalArticleKey")
    s=sub(s,"current.relevanceScore > best.relevanceScore ? current","comparableScore(current) > comparableScore(best) ? current")
    s=sub(s,"article.relevanceScore === canonical.relevanceScore;","isSameRating(article, canonical);")
    s=sub(s,"          relevanceScore: canonical.relevanceScore,\n","          relevanceScore: canonical.relevanceScore,\n          relevanceScale: canonical.relevanceScale,\n")
    s=sub(s,"/** Pick the highest-relevance copy","const isSameRating = (a: RankedArticle, b: RankedArticle): boolean =>\n  a.relevanceScore === b.relevanceScore && a.relevanceScale === b.relevanceScale;\n\n/** Pick the highest-relevance copy")
    s=sub(s,"entry.articles.filter((a) => a.relevanceScore >= pruneScore)","entry.articles.filter(\n      (a) => !isRated(a) || a.relevanceScore >= pruneScore,\n    )")
    wr(p,s)
    for p,rel in (('src/store/slices/knowledgeBaseSlice.ts','../../lib/'),('src/contexts/KnowledgeBaseContext.tsx','../lib/')):
        s=rd(p)
        s=sub(s,"article.relevanceScore > existing.relevanceScore","comparableScore(article) > comparableScore(existing)")
        i=s.index("import { aggregateArticle }"); s=s[:i]+f"import {{ comparableScore }} from '{rel}relevanceScore';\n"+s[i:]
        wr(p,s)
    p='src/components/knowledge-base/useKnowledgeBaseLogic.ts'; s=rd(p)
    s=sub(s,"b.relevanceScore - a.relevanceScore","comparableScore(b) - comparableScore(a)")
    i=s.rindex("\nimport "); j=s.index(";\n",i)+2
    s=s[:j]+"import { comparableScore } from '../../lib/relevanceScore';\n"+s[j:]
    wr(p,s)
    p='src/lib/reportOrigin.ts'; s=rd(p)
    s=sub(s,"import { getProviderMeta } from '../services/providers/provider';","import { AI_PROVIDERS } from '../services/providers/provider';")
    s=sub(s,"  provenance: ReportGenerationProvenance | undefined,\n): string | undefined {\n","  stored: ReportGenerationProvenance | undefined,\n): string | undefined {\n  const provenance = cleanProvenance(stored);\n")
    s=sub(s,"[getProviderMeta(providerId).label]","[providerName(providerId)]")
    s=sub(s,"export function describe","/** A report from a later version can name a provider this one does not know. */\nconst providerName = (id: AIProviderSelection): string =>\n  Object.hasOwn(AI_PROVIDERS, id) ? AI_PROVIDERS[id].label : id;\n\nexport function describe")
    s=sub(s,"import type { ReportGenerationProvenance }","import type { AIProviderSelection } from '../services/providers/types';\nimport { cleanProvenance } from './reportProvenance';\nimport type { ReportGenerationProvenance }")
    wr(p,s)
