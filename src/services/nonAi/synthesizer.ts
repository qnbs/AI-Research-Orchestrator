/**
 * Synthesizer for the Non-AI Programmatic Research Engine.
 * Extractive TL;DR and template-based narrative generation.
 */

import type { RankedArticle, ResearchReport } from '../../types';
import type { ExtractiveSynthesis, NarrativeSection } from './types';
import {
  buildGroundedSynthesisFromExtractive,
  buildAssessedGroundedSynthesis,
} from '../../lib/groundedSynthesis';
import { corpusContainsDemo, inferArticleSourceClass } from '../../lib/articleSourceClass';
import { formatLegacyArticleKeyLabel } from '../../lib/sourceIdentifier';
import { tokenize, jaccardSimilarity, splitSentences, stemmedTokens, cosineBag } from './utils';

/**
 * Extractive TL;DR for a single abstract: picks the sentence most central to the
 * abstract (cosine similarity to the whole text), preferring a first+last blend
 * when centrality is weak. Targets ~30 words. Distinct from
 * `generateExtractiveTldr` above, which synthesizes across multiple articles.
 */
export function generateHeuristicTldr(abstract: string): string {
  const text = abstract?.trim() ?? '';
  if (!text) {
    return 'Heuristic mode: no abstract available for summarization.';
  }

  const sentences = splitSentences(text);
  if (sentences.length === 0) {
    return clipWords(text, 30);
  }

  if (sentences.length === 1) {
    return clipWords(sentences[0], 30);
  }

  const allTokens = stemmedTokens(text);
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < sentences.length; i++) {
    const score = cosineBag(stemmedTokens(sentences[i]), allTokens);
    // Slight preference for earlier informative sentences
    const adjusted = score + (i === 0 ? 0.05 : 0) + (i === sentences.length - 1 ? 0.02 : 0);
    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestIdx = i;
    }
  }

  let tldr = sentences[bestIdx];
  if (bestScore < 0.15) {
    tldr = `${sentences[0]} ${sentences[sentences.length - 1]}`;
  }

  return clipWords(tldr, 30);
}

function clipWords(text: string, maxWords: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  if (words.length <= maxWords) return words.join(' ');
  return `${words.slice(0, maxWords).join(' ')}…`;
}

/**
 * Key-sentence extraction for longer narratives (up to `count` sentences).
 */
export function extractKeySentences(text: string, count = 3): string[] {
  const sentences = splitSentences(text);
  if (sentences.length <= count) return sentences;
  const allTokens = stemmedTokens(text);
  const scored = sentences.map((s, i) => ({
    s,
    i,
    score: cosineBag(stemmedTokens(s), allTokens),
  }));
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored
    .slice(0, count)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

/**
 * Stream synthesis markdown in small chunks for UI parity with live-provider streaming.
 */
export async function* streamSynthesisChunks(
  markdown: string,
  signal?: AbortSignal,
  chunkSize = 48,
): AsyncGenerator<string> {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new RangeError('chunkSize must be a positive integer');
  }
  for (let i = 0; i < markdown.length; i += chunkSize) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    yield markdown.slice(i, i + chunkSize);
    // Yield to event loop without real delay (deterministic tests)
    await Promise.resolve();
  }
}

/**
 * Generate extractive TL;DR from top articles.
 * Uses sentence centrality and query overlap heuristics.
 */
export function generateExtractiveTldr(
  articles: RankedArticle[],
  query: string,
  maxSentences = 5,
): ExtractiveSynthesis {
  const queryTokens = tokenize(query, 'all');
  const sentences: Array<{
    pmid: string;
    sentence: string;
    score: number;
  }> = [];

  // Extract sentences from abstracts
  for (const article of articles.slice(0, 10)) {
    if (!article.summary) continue;

    const articleSentences = splitSentences(article.summary).filter((s) => s.length < 300);

    for (const sentence of articleSentences) {
      const sentenceTokens = tokenize(sentence, 'all');
      const overlap = jaccardSimilarity(queryTokens, sentenceTokens);
      const positionScore = sentence.length > 50 ? 1 : 0.5; // Prefer longer sentences

      sentences.push({
        pmid: article.pmid,
        sentence,
        score: overlap * 0.7 + positionScore * 0.3,
      });
    }
  }

  // Sort by score and take top sentences
  const topSentences = sentences.sort((a, b) => b.score - a.score).slice(0, maxSentences);

  // The sentences come from different studies, so each one names its source.
  const tldr = topSentences
    .map((s) => `${s.sentence} [${formatLegacyArticleKeyLabel(s.pmid)}]`)
    .join(' ');

  return {
    tldr,
    keyFindings: topSentences,
    synthesisMode: 'extractive-template',
  };
}

/**
 * Generate narrative sections using templates.
 */
export function generateNarrativeSections(
  articles: RankedArticle[],
  query: string,
): NarrativeSection[] {
  const sections: NarrativeSection[] = [];

  const isDemoCorpus = corpusContainsDemo(articles);

  // Background section
  const backgroundPmids = articles.slice(0, 3).map((a) => a.pmid);
  sections.push({
    title: 'Background',
    content: isDemoCorpus
      ? `This report is an EDUCATIONAL SYNTHETIC DEMO for "${query}". ` +
        `It uses locally curated demo fixtures — NOT retrieved PubMed or preprint literature. ` +
        `The demo corpus contributed ${articles.length} synthetic ${articleNoun(articles.length)} with dates ${describeYears(articles)}.`
      : `This report is an extractive template assembled from retrieved titles and abstracts, not a live-model draft. ` +
        `It covers literature on "${query}" from ${describeRetrievedSourceLabels(articles)}. ` +
        `The search retrieved ${articles.length} ${articleNoun(articles.length)} published ${describeYears(articles)}.`,
    pmids: backgroundPmids,
  });

  // Key Findings section
  const findingsPmids = articles.slice(0, 5).map((a) => a.pmid);
  const findingsContent = articles
    .slice(0, 5)
    .map((a) => {
      const idLabel = formatLegacyArticleKeyLabel(a.pmid);
      return `- ${a.title} (${a.pubYear}) [${idLabel}]`;
    })
    .join('\n');
  sections.push({
    title: 'Key Findings',
    content: findingsContent,
    pmids: findingsPmids,
  });

  // Methods Overview section
  const studyDesigns = articles.filter((a) => {
    // PubMed lists several types, often "Journal Article" first.
    const labels = [a.articleType ?? '', ...(a.publicationTypes ?? [])];
    return labels.some((label) =>
      /randomi[sz]ed|trial|systematic review|meta[\s-]?analysis/i.test(label),
    );
  });
  const designSummary =
    studyDesigns.length > 0
      ? `${studyDesigns.length} of ${articles.length} ${articleNoun(articles.length)} ` +
        (studyDesigns.length === 1
          ? `is labelled as a trial, systematic review or meta-analysis`
          : `are labelled as trials, systematic reviews or meta-analyses`) +
        ` by publication type.`
      : `No article is labelled as a trial, systematic review or meta-analysis.`;
  sections.push({
    title: 'Methods Overview',
    content: `${designSummary} Study quality was not assessed.`,
    pmids: studyDesigns.slice(0, 3).map((a) => a.pmid),
  });

  // Conclusion section
  const conclusionPmids = articles.slice(0, 2).map((a) => a.pmid);
  sections.push({
    title: 'Conclusion',
    content:
      `This template draws no conclusion across studies on "${query}". ` +
      `Read the cited abstracts before relying on any finding.`,
    pmids: conclusionPmids,
  });

  return sections;
}

/**
 * Honest source list from corpus stamps — never claim arXiv when none was retrieved.
 */
export function describeRetrievedSourceLabels(articles: RankedArticle[]): string {
  const classes = new Set(articles.map(inferArticleSourceClass));
  const labels: string[] = [];
  if (classes.has('pubmed-retrieved')) labels.push('PubMed');
  if (classes.has('arxiv-retrieved')) labels.push('arXiv');
  if (classes.has('preprint-retrieved')) labels.push('Europe PMC preprints');
  if (labels.length === 0) return 'retrieved sources';
  return labels.join(' and ');
}

const articleNoun = (count: number): string => (count === 1 ? 'article' : 'articles');

/** "in 2024" or "between 2019 and 2024", as a continuation of a sentence. */
function describeYears(articles: RankedArticle[]): string {
  const years = articles.map((a) => parseInt(a.pubYear, 10)).filter((y) => !isNaN(y));
  if (years.length === 0) return 'in unknown years';

  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? `in ${min}` : `between ${min} and ${max}`;
}

/**
 * Generate a complete research report from curated articles.
 */
export function generateResearchReport(articles: RankedArticle[], query: string): ResearchReport {
  const synthesis = generateExtractiveTldr(articles, query);
  const sections = generateNarrativeSections(articles, query);

  // Structured outline: each template section keeps its heading so the
  // markdown is not a heading-less blob of extractive paragraphs.
  const synthesisMarkdown = [
    `## TL;DR`,
    ``,
    // Not part of `tldr`: this note is no claim from the literature.
    synthesis.tldr || 'No sentences could be taken from the abstracts of the retrieved articles.',
    ``,
    ...sections.flatMap((s) => [`## ${s.title}`, ``, s.content, ``]),
  ].join('\n');

  // Generate overall keywords
  const keywordCounts = new Map<string, number>();
  for (const article of articles) {
    for (const kw of article.keywords ?? []) {
      keywordCounts.set(kw, (keywordCounts.get(kw) ?? 0) + 1);
    }
  }
  const overallKeywords = Array.from(keywordCounts.entries())
    .map(([keyword, frequency]) => ({ keyword, frequency }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);

  // Generate insights
  const aiGeneratedInsights = generateInsights(articles, query);

  const rawGrounded = buildGroundedSynthesisFromExtractive(synthesis, sections);

  return {
    generatedQueries: [{ query, explanation: 'Non-AI MeSH-based query construction' }],
    rankedArticles: articles,
    synthesis: synthesisMarkdown,
    aiGeneratedInsights,
    overallKeywords,
    groundedSynthesis: buildAssessedGroundedSynthesis(
      rawGrounded.claims,
      articles,
      'extractive-template',
    ),
  };
}

/**
 * Generate heuristic insights from articles.
 */
function generateInsights(
  articles: RankedArticle[],
  query: string,
): { question: string; answer: string; supportingArticles: string[] }[] {
  const insights: { question: string; answer: string; supportingArticles: string[] }[] = [];

  // Insight 1: Most cited/high-scoring articles
  const topArticles = articles.slice(0, 3);
  if (topArticles.length > 0) {
    insights.push({
      question: `What are the highest-scoring articles for "${query}"?`,
      answer: topArticles
        .map((a) => `${a.title} (${formatLegacyArticleKeyLabel(a.pmid)})`)
        .join('; '),
      supportingArticles: topArticles.map((a) => a.pmid),
    });
  }

  // Insight 2: Open access availability
  const oaArticles = articles.filter((a) => a.isOpenAccess);
  const oaPercentage =
    articles.length > 0 ? Math.round((oaArticles.length / articles.length) * 100) : 0;
  insights.push({
    question: 'What proportion of articles are open access?',
    answer: `${oaArticles.length} of ${articles.length} articles (${oaPercentage}%) are open access.`,
    supportingArticles: oaArticles.slice(0, 5).map((a) => a.pmid),
  });

  // Insight 3: Publication types
  const typeCounts = new Map<string, number>();
  for (const a of articles) {
    const type = a.articleType ?? 'Unknown';
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
  }
  const types = [...typeCounts.entries()].map(([t, c]) => `${t} (${c})`).join(', ');
  insights.push({
    question: 'What study designs are represented?',
    answer: types || 'No study types identified.',
    supportingArticles: articles.slice(0, 3).map((a) => a.pmid),
  });

  return insights;
}
