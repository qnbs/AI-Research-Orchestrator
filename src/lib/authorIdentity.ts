/**
 * Author identity matching and corpus-scoped profile metrics (P0-A).
 * No fabricated bibliometrics — publication counts only from retrieved records.
 */

import type { AuthorCluster, RankedArticle } from '../types';

const NAME_PARTICLES = new Set(['van', 'von', 'de', 'da', 'del', 'der', 'den', 'di', 'la', 'le']);
const COLLECTIVE_AUTHOR_TOKENS = new Set([
  'anonymous',
  'consortium',
  'collaborators',
  'committee',
  'group',
  'investigators',
  'organization',
  'organisation',
  'team',
  'who',
  'cdc',
  'nih',
]);

const SPECIAL_LATIN_FOLDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/ß/g, 'ss'],
  [/ø/g, 'o'],
  [/ł/g, 'l'],
  [/đ|ð/g, 'd'],
  [/þ/g, 'th'],
  [/æ/g, 'ae'],
  [/œ/g, 'oe'],
];

type ParsedAuthorName = { surname: string; givenTokens: string[] };
type NameToken = { raw: string; normalized: string };
type TokenComparison = { left: string; right: string };

/** Normalize author names for deterministic identity comparison without collapsing diacritics to spaces. */
export const normalizeAuthorNameForMatch = (name: string): string => {
  let folded = name
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  for (const [pattern, replacement] of SPECIAL_LATIN_FOLDS) {
    folded = folded.replace(pattern, replacement);
  }
  return folded
    .replace(/\./g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const isAllCapsWord = (cleaned: string): boolean =>
  cleaned === cleaned.toUpperCase() && cleaned !== cleaned.toLowerCase();

const isExplicitInitial = (token: NameToken): boolean => {
  const cleaned = token.raw.replace(/[.-]/g, '');
  if (!cleaned || !/^\p{L}+$/u.test(cleaned)) return false;
  if (cleaned.length === 1 || token.raw.includes('.')) return true;
  return cleaned.length <= 3 && isAllCapsWord(cleaned);
};

const isTrailingInitialCluster = (token: NameToken): boolean => {
  if (isExplicitInitial(token)) return true;
  const cleaned = token.raw.replace(/[.-]/g, '');
  if (!cleaned || !/^\p{L}+$/u.test(cleaned)) return false;
  return isAllCapsWord(cleaned);
};

const isLowercaseShortToken = (token: NameToken): boolean => {
  const cleaned = token.raw.replace(/[.-]/g, '');
  return cleaned.length >= 2 && cleaned.length <= 3 && cleaned === cleaned.toLowerCase();
};

const toNameTokens = (segment: { raw: string }): NameToken[] =>
  segment.raw
    .trim()
    .split(/\s+/)
    .map((raw) => ({ raw, normalized: normalizeAuthorNameForMatch(raw) }))
    .filter((token) => token.normalized.length > 0 && !NAME_PARTICLES.has(token.normalized));

const expandGivenTokens = (tokens: readonly NameToken[], expandAllCaps = false): string[] => {
  const result: string[] = [];
  for (const token of tokens) {
    const shouldExpand = expandAllCaps ? isTrailingInitialCluster(token) : isExplicitInitial(token);
    if (shouldExpand) {
      result.push(...Array.from(token.normalized.replace(/-/g, '')));
    } else {
      result.push(token.normalized);
    }
  }
  return result;
};

const parseCommaAuthorName = (trimmed: string, commaIdx: number): ParsedAuthorName | null => {
  const surnameTokens = toNameTokens({ raw: trimmed.slice(0, commaIdx) });
  const surname = surnameTokens.map((t) => t.normalized).join(' ');
  if (!surname) return null;
  const givenTokens = expandGivenTokens(toNameTokens({ raw: trimmed.slice(commaIdx + 1) }), false);
  return { surname, givenTokens };
};

const splitTrailingInitials = (parts: readonly NameToken[]): number => {
  let idx = parts.length;
  while (idx > 1 && isTrailingInitialCluster(parts[idx - 1])) {
    idx -= 1;
  }
  return idx;
};

const buildWesternParse = (parts: readonly NameToken[]): ParsedAuthorName => ({
  surname: parts[parts.length - 1].normalized,
  givenTokens: expandGivenTokens(parts.slice(0, -1), false),
});

const buildSurnameFirstParse = (
  parts: readonly NameToken[],
  splitIdx: number,
): ParsedAuthorName => ({
  surname: parts
    .slice(0, splitIdx)
    .map((t) => t.normalized)
    .join(' '),
  givenTokens: expandGivenTokens(parts.slice(splitIdx), true),
});

const buildNonCommaCandidates = (parts: readonly NameToken[]): ParsedAuthorName[] => {
  const trailingStart = splitTrailingInitials(parts);
  const last = parts[parts.length - 1];
  if (trailingStart < parts.length) {
    const candidates = [buildSurnameFirstParse(parts, trailingStart)];
    // ALL-CAPS surnames like "John DOE" can also be Western order.
    if (!last.raw.includes('.') && last.normalized.length >= 2) {
      candidates.push(buildWesternParse(parts));
    }
    return candidates;
  }

  const candidates = [buildWesternParse(parts)];
  // Lowercase PubMed-style forms like "smith ja" have ambiguous casing.
  if (isLowercaseShortToken(last)) {
    candidates.push({
      surname: parts
        .slice(0, -1)
        .map((t) => t.normalized)
        .join(' '),
      givenTokens: Array.from(last.normalized.replace(/-/g, '')),
    });
  }
  return candidates;
};

/** Parse comma ("Surname, Given"), PubMed ("Surname JA" / "Surname J A"), or Western names. */
const parseAuthorNameCandidates = (input: { raw: string }): ParsedAuthorName[] => {
  const trimmed = input.raw.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx > 0) {
    const parsed = parseCommaAuthorName(trimmed, commaIdx);
    return parsed ? [parsed] : [];
  }

  const parts = toNameTokens({ raw: trimmed });
  if (parts.length === 0) return [];
  if (parts.length === 1) return [{ surname: parts[0].normalized, givenTokens: [] }];
  return buildNonCommaCandidates(parts);
};

const singleTokenMatches = ({ left, right }: TokenComparison): boolean => {
  if (left === right) return true;
  if (left.length === 1) return right.startsWith(left);
  if (right.length === 1) return left.startsWith(right);
  return false;
};

const givenNamesMatch = (left: ParsedAuthorName, right: ParsedAuthorName): boolean => {
  if (left.givenTokens.length === 0 || right.givenTokens.length === 0) return true;
  const sharedCount = Math.min(left.givenTokens.length, right.givenTokens.length);
  for (let i = 0; i < sharedCount; i++) {
    if (!singleTokenMatches({ left: left.givenTokens[i], right: right.givenTokens[i] })) {
      return false;
    }
  }
  return true;
};

const parsedAuthorsMatch = (left: ParsedAuthorName, right: ParsedAuthorName): boolean =>
  left.surname === right.surname && givenNamesMatch(left, right);

/**
 * Exact identity check for authorship and co-author exclusion.
 * Supports diacritics, comma-formatted names, inverted PubMed initials, and hyphenated surnames.
 */
export const isSameAuthorIdentity = (candidate: string, targetName: string): boolean => {
  const cNorm = normalizeAuthorNameForMatch(candidate);
  const tNorm = normalizeAuthorNameForMatch(targetName);
  if (!cNorm || !tNorm) return false;
  if (cNorm === tNorm) return true;

  const cCandidates = parseAuthorNameCandidates({ raw: candidate });
  const tCandidates = parseAuthorNameCandidates({ raw: targetName });
  if (cCandidates.length === 0 || tCandidates.length === 0) return false;

  return cCandidates.some((left) => tCandidates.some((right) => parsedAuthorsMatch(left, right)));
};

const toRawNameTokens = (rawSegment: string): NameToken[] =>
  rawSegment
    .trim()
    .split(/\s+/)
    .map((raw) => ({ raw, normalized: normalizeAuthorNameForMatch(raw) }))
    .filter((token) => token.normalized.length > 0);

const isSingleCommaFormattedAuthor = (segment: string): boolean => {
  const parts = segment.split(',');
  if (parts.length !== 2) return false;
  const leftRaw = toRawNameTokens(parts[0]);
  const leftCore = leftRaw.filter((token) => !NAME_PARTICLES.has(token.normalized));
  const rightTokens = toNameTokens({ raw: parts[1] });
  if (leftCore.length !== 1 || rightTokens.length === 0) return false;
  if (COLLECTIVE_AUTHOR_TOKENS.has(leftCore[0].normalized)) return false;
  if (leftRaw.length > 1 && isTrailingInitialCluster(leftRaw[leftRaw.length - 1])) return false;
  return true;
};

const splitSegmentByComma = (segment: string): string[] => {
  const cleaned = segment.trim().replace(/,+$/, '');
  if (!cleaned) return [];
  if (!cleaned.includes(',') || isSingleCommaFormattedAuthor(cleaned)) {
    return [cleaned];
  }
  return cleaned.split(',');
};

/**
 * Split a PubMed or citation author list while preserving single comma-formatted
 * names such as `"Smith, John A"` or semicolon-separated `"Smith, J A; Doe, Jane"`,
 * and still splitting mixed comma + conjunction/semicolon lists.
 */
export const splitAuthorField = (authorsField: string | undefined): string[] => {
  if (!authorsField?.trim()) return [];
  const trimmed = authorsField.trim();
  const primarySegments =
    trimmed.includes(';') || /\sand\s/i.test(trimmed) ? trimmed.split(/;|\sand\s/i) : [trimmed];
  return primarySegments
    .flatMap(splitSegmentByComma)
    .map((author) => author.trim())
    .filter((author) => author.length > 0 && !/^et\s+al/i.test(author));
};

export type AuthorshipPosition = 'first' | 'last' | 'middle' | 'single' | 'unresolved';

/** Resolve authorship position for a target author on one publication record. */
export const resolveAuthorshipPosition = (
  authorsField: string | undefined,
  targetName: string,
): AuthorshipPosition => {
  const authors = splitAuthorField(authorsField);
  if (authors.length === 0) return 'unresolved';

  const matches = authors.map((name) => isSameAuthorIdentity(name, targetName));
  const matchCount = matches.filter(Boolean).length;
  if (matchCount !== 1) return 'unresolved';
  if (authors.length === 1) return 'single';

  const idx = matches.findIndex(Boolean);
  if (idx === 0) return 'first';
  if (idx === authors.length - 1) return 'last';
  return 'middle';
};

export const countAuthorshipPositions = (
  articles: readonly Partial<RankedArticle>[],
  targetName: string,
): { first: number; last: number; unresolved: number } => {
  let first = 0;
  let last = 0;
  let unresolved = 0;
  for (const article of articles) {
    const position = resolveAuthorshipPosition(article.authors, targetName);
    if (position === 'first' || position === 'single') first += 1;
    else if (position === 'last') last += 1;
    else unresolved += 1;
  }
  return { first, last, unresolved };
};

/** Publication counts per calendar year from retrieved corpus (not citations). */
export const computePublicationsPerYear = (
  articles: readonly Partial<RankedArticle>[],
): Record<string, number> => {
  const byYear: Record<string, number> = {};
  for (const article of articles) {
    const year = parseInt(article.pubYear ?? '', 10);
    if (!Number.isFinite(year) || year < 1000 || year > 2100) continue;
    const key = String(year);
    byYear[key] = (byYear[key] ?? 0) + 1;
  }
  return byYear;
};

const corpusKeysFromArticles = (articles: readonly Partial<RankedArticle>[]): Set<string> =>
  new Set(articles.map((a) => a.pmid).filter((pmid): pmid is string => Boolean(pmid)));

/** Restrict cluster PMIDs to the retrieval corpus — model output cannot add IDs. */
export const intersectClustersWithCorpus = (
  clusters: AuthorCluster[],
  articles: readonly Partial<RankedArticle>[],
): AuthorCluster[] => {
  const corpusKeys = corpusKeysFromArticles(articles);
  return clusters.map((cluster) => {
    const pmids = cluster.pmids.filter((pmid) => corpusKeys.has(pmid));
    return {
      ...cluster,
      pmids,
      publicationCount: pmids.length,
    };
  });
};

/** Build honest author metrics from corpus records only. */
export const buildAuthorMetricsFromCorpus = (
  articles: readonly Partial<RankedArticle>[],
  targetName: string,
  publicationCount: number,
): {
  hIndex: null;
  totalCitations: null;
  publicationCount: number;
  publicationsPerYear: Record<string, number>;
  publicationsAsFirstAuthor: number;
  publicationsAsLastAuthor: number;
} => {
  const authorship = countAuthorshipPositions(articles, targetName);
  return {
    hIndex: null,
    totalCitations: null,
    publicationCount,
    publicationsPerYear: computePublicationsPerYear(articles),
    publicationsAsFirstAuthor: authorship.first,
    publicationsAsLastAuthor: authorship.last,
  };
};

/** Downgrade legacy profiles that stored fabricated citation timelines or estimates. */
export const sanitizeLegacyAuthorMetrics = (
  metrics: import('../types').AuthorMetrics,
  articles: readonly Partial<RankedArticle>[],
  targetName: string,
): import('../types').AuthorMetrics => {
  const rebuilt = buildAuthorMetricsFromCorpus(articles, targetName, metrics.publicationCount);
  return {
    ...rebuilt,
    citationsPerYear: undefined,
  };
};
