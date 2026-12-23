/**
 * German search terms with their English equivalents. PubMed and Europe PMC index
 * English terms, so a German word finds next to nothing there. Each line lists the
 * forms of one term and the English term, which PubMed knows.
 */
const TERMS = `
abhängigkeit, sucht: addiction
ältere, älteren, senioren: elderly
ältere menschen, älteren menschen, ältere erwachsene, älteren erwachsenen: older adults
adipositas, fettleibigkeit, übergewicht: obesity
alkohol: alcohol
allergie, allergien: allergy
alzheimerkrankheit, alzheimer-krankheit: alzheimer
angst, angststörung, angststörungen: anxiety
antibiotika, antibiotikum: antibiotics
antibiotikaresistenz, antibiotikaresistenzen: antibiotic resistance
arbeitsplatz: workplace
armut: poverty
arzneimittel, medikament, medikamente, medikamenten: drugs
atemwegserkrankung, atemwegserkrankungen: respiratory disease
aufklärung: education
bakterien: bacteria
behandlung, behandlungen: treatment
bevölkerung: population
bewegung, sport, körperliche aktivität, körperlicher aktivität: exercise
bluthochdruck, hypertonie: hypertension
blutdruck: blood pressure
brustkrebs: breast cancer
darmflora, darmmikrobiom: gut microbiome
darmkrebs: colorectal cancer
demenz: dementia
depression, depressionen: depression
desinformation: disinformation
diagnose, diagnostik: diagnosis
einsamkeit: loneliness
entzündung, entzündungen, entzuendung: inflammation
epilepsie: epilepsy
erkältung: common cold
ernährung: diet
erschöpfung: fatigue
erwachsene, erwachsenen: adults
essstörung, essstörungen: eating disorders
falschinformation, falschinformationen, fehlinformation, fehlinformationen: misinformation
falschnachrichten: fake news
faktencheck, faktenchecks: fact checking
fasten: fasting
frauen: women
früherkennung: early detection
frühgeburt, frühgeburten: preterm birth
gedächtnis: memory
gesundheit: health
gesundheitskompetenz: health literacy
gesundheitskommunikation: health communication
grippe, influenza: influenza
hausarzt, hausärzte: general practitioners
hautkrebs: skin cancer
herz: heart
herzinfarkt: myocardial infarction
herzinsuffizienz, herzschwäche: heart failure
herzkrankheit, herzkrankheiten: heart disease
hirnschlag, schlaganfall, schlaganfälle: stroke
immuntherapie: immunotherapy
impfbereitschaft: vaccine acceptance
impfgegner: anti-vaccination
impfskepsis, impfzögerlichkeit: vaccine hesitancy
impfstoff, impfstoffe, impfstoffen: vaccines
impfung, impfungen: vaccination
infektion, infektionen: infection
intervallfasten: intermittent fasting
jugendliche, jugendlichen: adolescents
karzinom: carcinoma
kinder, kindern: children
kaffee: coffee
klimawandel: climate change
knochenbruch, fraktur, frakturen: fracture
kopfschmerz, kopfschmerzen: headache
korrektur, korrekturen, richtigstellung: correction
krankenhaus, krankenhäuser: hospital
krankenpflege, pflege: nursing
krankheit, krankheiten, erkrankung, erkrankungen: disease
krebs: cancer
künstliche intelligenz, künstlicher intelligenz: artificial intelligence
langzeitfolgen: long-term effects
leber: liver
lebensqualität: quality of life
luftverschmutzung: air pollution
lunge, lungen: lung
lungenentzündung: pneumonia
lungenkrebs: lung cancer
männer, männern: men
maschinelles lernen, maschinellem lernen: machine learning
masern: measles
migräne: migraine
nebenwirkung, nebenwirkungen: side effects
niere, nieren: kidney
niereninsuffizienz: renal insufficiency
operation, operationen, chirurgie: surgery
pandemie: pandemic
prävention, praevention, vorbeugung: prevention
psychische gesundheit, psychischer gesundheit, psychischen gesundheit: mental health
psychotherapie: psychotherapy
rauchen: smoking
risiko, risiken: risk
risikofaktor, risikofaktoren: risk factors
rückenschmerz, rückenschmerzen: back pain
säugling, säuglinge, säuglingen: infants
schizophrenie: schizophrenia
schlaf: sleep
schlafqualität: sleep quality
schlaflosigkeit, schlafstörung, schlafstörungen: insomnia
schmerz, schmerzen: pain
schmerzmittel: analgesics
schule, schulen: schools
schwangerschaft: pregnancy
schwangere, schwangeren: pregnant women
soziale medien, sozialen medien, sozialer medien: social media
sterblichkeit, mortalität: mortality
stillen: breastfeeding
studierende, studierenden, studenten: students
symptom, symptome, symptomen: symptoms
telemedizin: telemedicine
therapie, therapien: therapy
übertragung: transmission
überleben: survival
umwelt: environment
ursache, ursachen: causes
verhalten: behavior
verhaltenstherapie: behavioral therapy
verschwörungstheorie, verschwörungstheorien: conspiracy theories
vertrauen: trust
vorhofflimmern: atrial fibrillation
wechseljahre, wechseljahren: menopause
wirksamkeit: efficacy
wirkung, wirkungen, auswirkung, auswirkungen, effekt, effekte, einfluss: effects
zuckerkrankheit: diabetes
`;

const ENGLISH: ReadonlyMap<string, string> = new Map(
  TERMS.trim()
    .split('\n')
    .flatMap((line) => {
      const [german = '', english = ''] = line.split(': ');
      return german.split(', ').map((form) => [form, english] as const);
    }),
);
const LONGEST = Math.max(...[...ENGLISH.keys()].map((term) => term.split(' ').length));

/** Words that only a German sentence has. "die", "in" or "an" would be ambiguous. */
const GERMAN_GRAMMAR = new Set(
  (
    'der das des dem und oder bei beim von vom zu zum zur mit ohne für auf aus durch über unter ' +
    'zwischen nach wie auch ein eine einer eines einem einen ist sind im gegen'
  ).split(' '),
);
/** Endings that English does not have; "young" and "lung" are shorter than these words. */
const GERMAN_ENDING =
  /(?:[a-zäöüß]{4}ung|ungen|heit(?:en)?|keit(?:en)?|schaft(?:en)?|lich(?:e[nmrs]?)?|isch(?:e[nmrs]?)|ionen|ität(?:en)?)$/;
/** Names with an umlaut that English texts use as well. */
const INTERNATIONAL = new Set(['sjögren', 'löfgren', 'schönlein', 'waldenström', 'köhler']);

const looksGerman = (word: string): boolean =>
  !INTERNATIONAL.has(word) && (/[äöüß]/.test(word) || GERMAN_ENDING.test(word));

export interface TranslatedTopic {
  /** The topic in English as far as it is known; grammar words stay in place. */
  words: string[];
  translated: { from: string; to: string }[];
  /** German words without a known translation. They are not part of `words`. */
  untranslated: string[];
  /** Words of a German topic that may be German or international, such as a drug name. */
  unverified: string[];
}

/**
 * Puts the words of a topic into English. `isKnown` tells which words need no check,
 * for example grammar words and entries of the MeSH dictionary.
 */
export function translateTopicWords(
  source: readonly string[],
  isKnown: (word: string) => boolean,
): TranslatedTopic {
  const words: string[] = [];
  const translated: TranslatedTopic['translated'] = [];
  const untranslated: string[] = [];
  const unchanged: string[] = [];
  for (let index = 0; index < source.length;) {
    let length = Math.min(LONGEST, source.length - index);
    let from = source.slice(index, index + length).join(' ');
    while (length > 1 && !ENGLISH.has(from)) {
      length--;
      from = source.slice(index, index + length).join(' ');
    }
    const to = ENGLISH.get(from);
    if (to) {
      words.push(to);
      if (to !== from) translated.push({ from, to });
    } else if (!isKnown(from) && looksGerman(from)) {
      untranslated.push(from);
    } else {
      words.push(from);
      if (!isKnown(from)) unchanged.push(from);
    }
    index += length;
  }
  const isGerman =
    translated.length > 0 ||
    untranslated.length > 0 ||
    source.some((word) => GERMAN_GRAMMAR.has(word));
  return { words, translated, untranslated, unverified: isGerman ? unchanged : [] };
}
