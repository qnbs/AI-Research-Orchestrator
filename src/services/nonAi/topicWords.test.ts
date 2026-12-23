import { describe, expect, it } from 'vitest';
import { extractTopicTerms } from '../preprintQuery';
import { buildQueryLadder } from './queryBuilder';
import { hasNothingToSend, readTopic } from './topicWords';

describe('readTopic', () => {
  it('translates words and phrases, also when they are inflected', () => {
    const topic = readTopic('Korrektur von Fehlinformationen in sozialen Medien');
    expect(topic.translated).toEqual([
      { from: 'korrektur', to: 'correction' },
      { from: 'fehlinformationen', to: 'misinformation' },
      { from: 'sozialen medien', to: 'social media' },
    ]);
    expect(topic.untranslated).toEqual([]);
    expect(topic.unverified).toEqual([]);
  });

  it('keeps German words without a translation out of the search and names them', () => {
    const topic = readTopic('Wiedereingliederung nach Schlaganfall');
    expect(topic.words).toEqual(['nach', 'stroke']);
    expect(topic.untranslated).toEqual(['wiedereingliederung']);
  });

  it('sends words that can be international, but names them in a German topic', () => {
    const topic = readTopic('Wirkung von Metformin bei Kindern');
    expect(topic.words).toContain('metformin');
    expect(topic.unverified).toEqual(['metformin']);
  });

  it.each([
    'Prebunking and correction of misinformation on social media',
    'lung cancer in young adults',
    'die casting exposure and asthma',
    'Sjögren syndrome fatigue',
    'intermittent fasting and insulin sensitivity',
  ])('leaves the English topic "%s" alone', (text) => {
    expect(readTopic(text)).toMatchObject({ translated: [], untranslated: [], unverified: [] });
  });
});

describe('searches for a German topic', () => {
  it('ask PubMed and Europe PMC in English', () => {
    const topic = 'Korrektur von Fehlinformationen in sozialen Medien';
    expect(buildQueryLadder(topic)[0]?.query).toBe(
      '(correction AND misinformation AND ("Social Media"[MeSH Terms] OR "social media"[Title/Abstract]))',
    );
    expect(extractTopicTerms(topic)).toEqual(['correction', 'misinformation', 'social media']);
  });

  it('never contain a word that could not be translated, and say so', () => {
    const topic = 'Wiedereingliederung nach Schlaganfall';
    for (const { query, untranslated } of buildQueryLadder(topic)) {
      expect(query).not.toMatch(/wiedereingliederung/i);
      expect(untranslated).toEqual(['wiedereingliederung']);
    }
    expect(extractTopicTerms(topic)).toEqual(['stroke']);
  });

  it('are not sent at all when nothing can be translated', () => {
    expect(hasNothingToSend(readTopic('Wiedereingliederung'))).toBe(true);
    expect(extractTopicTerms('Wiedereingliederung')).toEqual([]);
    expect(hasNothingToSend(readTopic('what is it'))).toBe(false);
  });
});
