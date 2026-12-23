/**
 * Multi-word terms that lose their meaning when each word is searched alone.
 * Terms with synonyms belong in `meshDictionary.ts`, which keeps them together too.
 */
const FIXED_PHRASES: ReadonlySet<string> = new Set([
  'adverse effects',
  'adverse events',
  'air pollution',
  'artificial intelligence',
  'back pain',
  'blood glucose',
  'blood pressure',
  'body composition',
  'body mass index',
  'bone density',
  'breast cancer',
  'breast feeding',
  'chronic pain',
  'climate change',
  'clinical trial',
  'clinical trials',
  'cognitive behavioral therapy',
  'cognitive decline',
  'colorectal cancer',
  'conspiracy theories',
  'deep learning',
  'digital health',
  'eating disorders',
  'fact checking',
  'fake news',
  'fatty acids',
  'gene expression',
  'gene therapy',
  'gut microbiota',
  'health care',
  'health literacy',
  'heart failure',
  'heart rate',
  'immune response',
  'insulin resistance',
  'insulin sensitivity',
  'intensive care',
  'intermittent fasting',
  'language models',
  'large language models',
  'life expectancy',
  'low back pain',
  'lung cancer',
  'machine learning',
  'mental health',
  'multiple sclerosis',
  'natural language processing',
  'neural networks',
  'older adults',
  'physical activity',
  'physical therapy',
  'prostate cancer',
  'public opinion',
  'resistance training',
  'risk factor',
  'risk factors',
  'side effects',
  'skin cancer',
  'sleep quality',
  'social isolation',
  'social media',
  'social networks',
  'social support',
  'stem cell',
  'stem cells',
  'substance use',
  'vaccine hesitancy',
  'virtual reality',
  'weight loss',
  'young adults',
]);

const LONGEST = Math.max(...[...FIXED_PHRASES].map((phrase) => phrase.split(' ').length));

/** Joins neighbouring words that form a fixed phrase, the longest one first. */
export function joinPhrases(words: readonly string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < words.length;) {
    let length = Math.min(LONGEST, words.length - index);
    while (length > 1 && !FIXED_PHRASES.has(words.slice(index, index + length).join(' '))) length--;
    joined.push(words.slice(index, index + length).join(' '));
    index += length;
  }
  return joined;
}

/** "social media", but not "vitamin d": there the single character is a qualifier. */
export const isPhrase = (term: string): boolean =>
  term.includes(' ') && term.split(' ').every((word) => word.length > 1);
