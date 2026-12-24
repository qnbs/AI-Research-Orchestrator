import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AggregatedArticle, Settings } from '../types';
import { formatSourceList } from '../lib/exportIdentifiers';
import { exportCitations, exportInsightsToCsv, exportToCsv } from './exportService';

const article = (overrides: Partial<AggregatedArticle>): AggregatedArticle => ({
  pmid: '12345678',
  title: 'Title',
  authors: 'Author A',
  journal: 'Journal',
  pubYear: '2024',
  summary: '',
  relevanceScore: 1,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: true,
  sourceTitle: 'src',
  sourceId: 'sid',
  ...overrides,
});

const pubmed = article({ doi: '10.1000/journal_1' });
const preprint = article({ pmid: 'doi:10.1101/2024.01.02.573' });
const arxiv = article({ pmid: 'arxiv:2401.01234' });
const pmc = article({ pmid: 'pmcid:777' });
const demo = article({ pmid: 'demo:sample-1' });

const citationSettings: Settings['export']['citation'] = {
  includeAbstract: false,
  includeKeywords: false,
  includeTags: false,
  includePmcid: false,
};

const downloaded = (): Promise<string> =>
  (vi.mocked(URL.createObjectURL).mock.calls.at(-1)?.[0] as Blob).text();

const cite = (entry: AggregatedArticle, type: 'bib' | 'ris'): Promise<string> => {
  exportCitations([entry], citationSettings, type);
  return downloaded();
};

const csv = async (
  articles: AggregatedArticle[],
  columns: Settings['export']['csv']['columns'],
): Promise<string[]> => {
  exportToCsv(articles, 'topic', { columns, delimiter: ',' });
  return (await downloaded()).split('\n');
};

beforeEach(() => {
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BibTeX identifiers', () => {
  it('gives a PubMed article its PMID and its DOI', async () => {
    const bib = await cite(pubmed, 'bib');
    expect(bib).toContain('@article{PMID:12345678,');
    expect(bib).toContain('pmid    = {12345678}');
    expect(bib).toContain('doi     = {10.1000/journal_1}');
  });

  it('writes the DOI of a preprint as a DOI, never as a PMID', async () => {
    const bib = await cite(preprint, 'bib');
    expect(bib).toContain('@article{DOI:10.1101/2024.01.02.573,');
    expect(bib).toContain('doi     = {10.1101/2024.01.02.573}');
    expect(bib).not.toMatch(/pmid/i);
  });

  it('keeps a citation key valid when the DOI has reserved characters', async () => {
    const bib = await cite(article({ pmid: 'doi:10.1016/S0140-6736(20)1,2{x}' }), 'bib');
    expect(bib.split('\n')[0]).toBe('@article{DOI:10.1016/S0140-6736-20-1-2-x-,');
    expect(bib).toContain('doi     = {10.1016/S0140-6736(20)1,2\\{x\\}}');
  });

  it('keeps every character of a DOI with angle brackets', async () => {
    const bib = await cite(article({ doi: '10.1000/a<abc>b' }), 'bib');
    expect(bib).toContain('doi     = {10.1000/a<abc>b}');
  });

  it.each(['10.1000/a%b', '10.1000/a{b}c', '10.1000/a\\b', '10.1000/a$b~c_d#e&f'])(
    'gives back the DOI %s when a reference manager reads the file',
    async (doi) => {
      const bib = await cite(article({ doi }), 'bib');
      const field = /doi {5}= \{(.*)\},?$/m.exec(bib)?.[1] ?? '';
      // As in Zotero's importer: symbols first, then braces, then backslashes.
      const read = field
        .replaceAll('{\\textasciitilde}', '~')
        .replaceAll('{\\textbackslash}', '\uE000')
        .replace(/(?<!\\)[{}]/g, '')
        .replace(/\\([#$%&~_^\\{}])/g, '$1')
        .replaceAll('\uE000', '\\');
      expect(read).toBe(doi);
    },
  );

  it('escapes the year like every other field', async () => {
    expect(await cite(article({ pubYear: '2024}' }), 'bib')).toContain('year    = {2024\\}}');
  });

  it('does not repeat a PMCID that is the identifier as a note', async () => {
    const settings = { ...citationSettings, includePmcid: true };
    exportCitations([pmc], settings, 'bib');
    expect(await downloaded()).not.toContain('note');
    exportCitations([pmc], settings, 'ris');
    expect(await downloaded()).not.toContain('N1');
  });

  it('gives different articles different citation keys', async () => {
    const articles = ['doi:10.1000/a(b)c', 'doi:10.1000/a-b-c', 'doi:10.1000/a[b]c'];
    exportCitations(
      articles.map((pmid) => article({ pmid })),
      citationSettings,
      'bib',
    );
    expect((await downloaded()).match(/@article\{[^,]+/g)).toEqual([
      '@article{DOI:10.1000/a-b-c',
      '@article{DOI:10.1000/a-b-c_2',
      '@article{DOI:10.1000/a-b-c_3',
    ]);
  });

  it('never pairs an article with a stored DOI or PMCID that contradicts its identifier', async () => {
    const doi = await cite(article({ pmid: 'doi:10.1101/x', doi: '10.1101/y' }), 'bib');
    expect(doi).toContain('doi     = {10.1101/x}');
    const pmcid = await cite(article({ pmid: 'pmcid:777', pmcId: 'PMC888' }), 'bib');
    expect(pmcid).toContain('pmcid   = {PMC777}');
  });

  it('writes arXiv, PMC and demo identifiers under their own type', async () => {
    const arxivBib = await cite(arxiv, 'bib');
    expect(arxivBib).toContain('eprint  = {2401.01234}');
    expect(arxivBib).toContain('archiveprefix = {arXiv}');
    expect(arxivBib).not.toMatch(/pmid/i);
    const pmcBib = await cite(pmc, 'bib');
    expect(pmcBib).toContain('pmcid   = {PMC777}');
    expect(pmcBib).not.toMatch(/pmid\s*=/);
    const demoBib = await cite(demo, 'bib');
    expect(demoBib).toContain('Demo ID: sample-1');
    expect(demoBib).not.toMatch(/pmid/i);
  });
});

describe('RIS identifiers', () => {
  it('gives a PubMed article its PMID, DOI and link', async () => {
    const ris = await cite(pubmed, 'ris');
    expect(ris).toContain('ID  - 12345678\n');
    expect(ris).toContain('DO  - 10.1000/journal_1\n');
    expect(ris).toContain('UR  - https://pubmed.ncbi.nlm.nih.gov/12345678/\n');
  });

  it('writes the DOI of a preprint in the DOI field only', async () => {
    const ris = await cite(preprint, 'ris');
    expect(ris).toContain('DO  - 10.1101/2024.01.02.573\n');
    expect(ris).not.toContain('ID  - ');
  });

  it('keeps every character of a DOI and links to all of it', async () => {
    const ris = await cite(article({ pmid: 'doi:10.1000/a<abc>b#c?d' }), 'ris');
    expect(ris).toContain('DO  - 10.1000/a<abc>b#c?d\n');
    expect(ris).toContain('UR  - https://doi.org/10.1000/a%3Cabc%3Eb%23c%3Fd\n');
  });

  it('keeps an identifier on one line', async () => {
    const ris = await cite(article({ doi: '10.1000/a\nER  - ' }), 'ris');
    expect(ris).toContain('DO  - 10.1000/a ER -\n');
  });

  it('names the type of any other identifier', async () => {
    expect(await cite(arxiv, 'ris')).toContain('ID  - arXiv: 2401.01234\n');
    expect(await cite(pmc, 'ris')).toContain('ID  - PMCID: PMC777\n');
    const demoRis = await cite(demo, 'ris');
    expect(demoRis).toContain('ID  - Demo ID: sample-1\n');
    expect(demoRis).not.toContain('UR  - ');
  });
});

describe('CSV identifiers', () => {
  it('fills the PMID column with PMIDs only and has a DOI column', async () => {
    const lines = await csv([pubmed, preprint], ['pmid', 'doi', 'identifier']);
    expect(lines).toEqual([
      'pmid,doi,identifier',
      '12345678,10.1000/journal_1,PMID: 12345678',
      ',10.1101/2024.01.02.573,DOI: 10.1101/2024.01.02.573',
    ]);
  });

  it('adds the typed identifier when saved columns would lose it', async () => {
    expect(await csv([pubmed, preprint], ['pmid', 'title'])).toEqual([
      'pmid,identifier,title',
      '12345678,PMID: 12345678,Title',
      ',DOI: 10.1101/2024.01.02.573,Title',
    ]);
    expect((await csv([pubmed], ['pmid', 'title']))[0]).toBe('pmid,title');
  });

  it('skips blank sources of an insight', () => {
    expect(formatSourceList(['', ' ', '123'])).toBe('PMID: 123');
    expect(formatSourceList([' '])).toBe('');
  });

  it('labels the sources of an insight with their type', async () => {
    exportInsightsToCsv(
      [{ question: 'Q', answer: 'A', supportingArticles: ['12345678', 'doi:10.1101/x'] }],
      'topic',
    );
    expect((await downloaded()).split('\n')).toEqual([
      'ReportTopic,Question,Answer,Supporting Sources',
      'topic,Q,A,PMID: 12345678; DOI: 10.1101/x',
    ]);
  });
});
