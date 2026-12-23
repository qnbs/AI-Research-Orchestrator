/** The words of a topic as PubMed and Europe PMC are asked for them. */

import { translateTopicWords, type TranslatedTopic } from './germanTerms';
import { getMeshEntry } from './meshDictionary';
import { searchWords } from './searchWords';
import { QUERY_STOPWORDS } from './stopwords';

const needsNoCheck = (word: string): boolean =>
  QUERY_STOPWORDS.has(word) || getMeshEntry(word) !== undefined;

/** Splits a topic into words and phrases and puts German ones into English. */
export const readTopic = (topic: string): TranslatedTopic =>
  translateTopicWords(searchWords(topic), needsNoCheck);

/** True when a topic has German words only and none of them has a known translation. */
export const hasNothingToSend = ({ words, untranslated }: TranslatedTopic): boolean =>
  untranslated.length > 0 && words.every((word) => QUERY_STOPWORDS.has(word));
