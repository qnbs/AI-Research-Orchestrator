/**
 * Compact offline MeSH dictionary for query building.
 * High-value terms (~300) curated for biomedical literature search.
 * Provides MeSH term lookup and synonym expansion.
 */

/** MeSH term entry with synonyms. */
export interface MeshEntry {
  /** MeSH heading (unique identifier). */
  heading: string;
  /** MeSH UI (unique identifier number). */
  ui: string;
  /** Common synonyms and related terms. */
  synonyms: string[];
  /** Publication types associated with this term. */
  publicationTypes?: string[];
}

/** High-value MeSH terms for systematic reviews. */
export const MESH_DICTIONARY: Record<string, MeshEntry> = {
  // Diseases & Conditions
  'diabetes mellitus': {
    heading: 'Diabetes Mellitus',
    ui: 'D003920',
    synonyms: [
      'diabetes',
      'dm',
      'type 1 diabetes',
      'type 2 diabetes',
      't1d',
      't2d',
      'zuckerkrankheit',
    ],
    publicationTypes: ['review', 'systematic review'],
  },
  cancer: {
    heading: 'Neoplasms',
    ui: 'D009369',
    synonyms: [
      'cancer',
      'tumor',
      'tumour',
      'carcinoma',
      'oncology',
      'neoplasm',
      'krebs',
      'karzinom',
    ],
    publicationTypes: ['review', 'systematic review'],
  },
  'cardiovascular disease': {
    heading: 'Cardiovascular Diseases',
    ui: 'D002318',
    synonyms: [
      'cv disease',
      'heart disease',
      'cardiac disease',
      'cardiovascular',
      'herzkrankheit',
      'herzkreislauf',
    ],
    publicationTypes: ['review', 'systematic review'],
  },
  'alzheimers disease': {
    heading: 'Alzheimer Disease',
    ui: 'D000544',
    synonyms: ['alzheimer', 'ad', 'dementia', 'neurodegeneration', 'demenz'],
    publicationTypes: ['review', 'clinical trial'],
  },
  'covid-19': {
    heading: 'COVID-19',
    ui: 'D000086474',
    synonyms: ['covid', 'sars-cov-2', 'coronavirus', 'corona', 'ncov'],
    publicationTypes: ['review', 'systematic review', 'clinical trial'],
  },
  hypertension: {
    heading: 'Hypertension',
    ui: 'D006979',
    synonyms: [
      'high blood pressure',
      'htn',
      'arterial hypertension',
      'bluthochdruck',
      'hypertonie',
      'blutdruck',
    ],
    publicationTypes: ['review', 'meta-analysis'],
  },
  depression: {
    heading: 'Depressive Disorder',
    ui: 'D003866',
    synonyms: ['depression', 'major depression', 'mdd', 'depressive', 'depressionen'],
    publicationTypes: ['review', 'systematic review'],
  },
  stroke: {
    heading: 'Stroke',
    ui: 'D016582',
    synonyms: ['cerebrovascular accident', 'cva', 'brain attack', 'schlaganfall', 'hirnschlag'],
    publicationTypes: ['review', 'meta-analysis'],
  },
  fracture: {
    heading: 'Fracture Healing',
    ui: 'D005452',
    synonyms: ['fracture', 'broken bone', 'bone fracture', 'knochenbruch', 'fraktur'],
    publicationTypes: ['review', 'clinical trial'],
  },
  // Therapeutics & Interventions
  immunotherapy: {
    heading: 'Immunotherapy',
    ui: 'D000089375',
    synonyms: [
      'immunotherapy',
      'immune therapy',
      'checkpoint inhibitor',
      'car-t',
      'cell therapy',
      'immuntherapie',
    ],
    publicationTypes: ['review', 'clinical trial'],
  },
  chemotherapy: {
    heading: 'Drug Therapy',
    ui: 'D004342',
    synonyms: ['chemotherapy', 'chemo', 'drug treatment', 'pharmacological', 'chemotherapie'],
    publicationTypes: ['review', 'clinical trial'],
  },
  surgery: {
    heading: 'Surgical Procedures, Operative',
    ui: 'D013604',
    synonyms: ['surgery', 'operation', 'surgical', 'operative', 'chirurgie'],
    publicationTypes: ['review', 'clinical trial'],
  },
  // Methods & Study Types
  'meta-analysis': {
    heading: 'Meta-Analysis as Topic',
    ui: 'D008673',
    synonyms: ['meta-analysis', 'meta analysis', 'systematic review'],
    publicationTypes: ['meta-analysis'],
  },
  'systematic review': {
    heading: 'Review as Topic',
    ui: 'D016266',
    synonyms: ['systematic review', 'systematic literature review', 'slr'],
    publicationTypes: ['systematic review'],
  },
  'randomized controlled trial': {
    heading: 'Randomized Controlled Trials as Topic',
    ui: 'D016578',
    synonyms: ['rct', 'randomized trial', 'randomized controlled trial'],
    publicationTypes: ['randomized controlled trial'],
  },
  // Anatomy & Physiology
  liver: {
    heading: 'Liver',
    ui: 'D008099',
    synonyms: ['liver', 'hepatic', 'hepato', 'leber'],
    publicationTypes: ['review'],
  },
  kidney: {
    heading: 'Kidney',
    ui: 'D007673',
    synonyms: ['kidney', 'renal', 'nephro', 'niere', 'nieren'],
    publicationTypes: ['review'],
  },
  lung: {
    heading: 'Lung',
    ui: 'D008132',
    synonyms: ['lung', 'pulmonary', 'respiratory', 'lunge', 'lungen'],
    publicationTypes: ['review'],
  },
  // Public Health
  'public health': {
    heading: 'Public Health',
    ui: 'D010359',
    synonyms: ['public health', 'population health', 'epidemiology'],
    publicationTypes: ['review', 'systematic review'],
  },
  prevention: {
    heading: 'Primary Prevention',
    ui: 'D012407',
    synonyms: [
      'prevention',
      'preventive',
      'primary prevention',
      'secondary prevention',
      'praevention',
      'prävention',
    ],
    publicationTypes: ['review'],
  },
  'social media': {
    heading: 'Social Media',
    ui: 'D061108',
    synonyms: ['social media'],
  },
  // Phrases of `phrases.ts` with a heading of their own; checked at NCBI on 2026-12-23.
  'breast cancer': {
    heading: 'Breast Neoplasms',
    ui: 'D001943',
    synonyms: ['breast cancer', 'breast tumor', 'breast carcinoma'],
  },
  'colorectal cancer': {
    heading: 'Colorectal Neoplasms',
    ui: 'D015179',
    synonyms: ['colorectal cancer', 'colorectal carcinoma', 'colorectal tumor'],
  },
  'lung cancer': {
    heading: 'Lung Neoplasms',
    ui: 'D008175',
    synonyms: ['lung cancer', 'pulmonary cancer', 'lung carcinoma'],
  },
  'prostate cancer': {
    heading: 'Prostatic Neoplasms',
    ui: 'D011471',
    synonyms: ['prostate cancer', 'prostatic cancer'],
  },
  'skin cancer': {
    heading: 'Skin Neoplasms',
    ui: 'D012878',
    synonyms: ['skin cancer', 'skin tumor'],
  },
  'gut microbiota': {
    heading: 'Gastrointestinal Microbiome',
    ui: 'D000069196',
    synonyms: ['gut microbiota', 'gut microbiome', 'intestinal microbiota'],
  },
  'heart failure': {
    heading: 'Heart Failure',
    ui: 'D006333',
    synonyms: ['heart failure', 'cardiac failure'],
  },
  'heart rate': {
    heading: 'Heart Rate',
    ui: 'D006339',
    synonyms: ['heart rate', 'pulse rate'],
  },
  'immune response': {
    heading: 'Immunity',
    ui: 'D007109',
    synonyms: ['immune response', 'immune responses'],
  },
  'vaccine hesitancy': {
    heading: 'Vaccination Hesitancy',
    ui: 'D000088823',
    synonyms: ['vaccine hesitancy', 'vaccination hesitancy'],
  },
  // Merged from services/heuristics/queryFormulation.ts during the nonAi/heuristics
  // consolidation (ADR 0009) - these 13 topics had no entry here at all.
  aspirin: {
    heading: 'Aspirin',
    ui: 'D001241',
    synonyms: ['aspirin', 'acetylsalicylic acid', 'asa'],
    publicationTypes: ['review', 'randomized controlled trial'],
  },
  vaccine: {
    heading: 'Vaccines',
    ui: 'D014612',
    synonyms: ['vaccine', 'vaccination', 'vaccines', 'immunization', 'impfstoff', 'impfung'],
    publicationTypes: ['review', 'clinical trial'],
  },
  antibiotic: {
    heading: 'Anti-Bacterial Agents',
    ui: 'D000900',
    synonyms: ['antibiotic', 'antibiotics', 'antibacterial', 'antibiotikum', 'antibiotika'],
    publicationTypes: ['review', 'randomized controlled trial'],
  },
  asthma: {
    heading: 'Asthma',
    ui: 'D001249',
    synonyms: ['asthma', 'asthmatic'],
    publicationTypes: ['review', 'systematic review'],
  },
  obesity: {
    heading: 'Obesity',
    ui: 'D009765',
    synonyms: ['obesity', 'obese', 'overweight', 'adipositas', 'fettleibigkeit'],
    publicationTypes: ['review', 'systematic review'],
  },
  inflammation: {
    heading: 'Inflammation',
    ui: 'D007249',
    synonyms: ['inflammation', 'inflammatory', 'entzuendung', 'entzündung'],
    publicationTypes: ['review'],
  },
  immunity: {
    heading: 'Immune System',
    ui: 'D007107',
    synonyms: ['immunity', 'immune system', 'immune'],
    publicationTypes: ['review'],
  },
  heart: {
    heading: 'Heart',
    ui: 'D006321',
    synonyms: ['heart', 'cardiac', 'herz'],
    publicationTypes: ['review'],
  },
  'myocardial infarction': {
    heading: 'Myocardial Infarction',
    ui: 'D009203',
    synonyms: ['myocardial infarction', 'heart attack', 'mi', 'herzinfarkt'],
    publicationTypes: ['review', 'clinical trial'],
  },
  'parkinson disease': {
    heading: 'Parkinson Disease',
    ui: 'D010300',
    synonyms: ['parkinson', "parkinson's disease", 'parkinsons disease', 'pd'],
    publicationTypes: ['review', 'clinical trial'],
  },
  epilepsy: {
    heading: 'Epilepsy',
    ui: 'D004827',
    synonyms: ['epilepsy', 'seizure', 'seizures', 'epilepsie'],
    publicationTypes: ['review', 'clinical trial'],
  },
  microbiome: {
    heading: 'Microbiota',
    ui: 'D064307',
    synonyms: ['microbiome', 'microbiota', 'gut microbiome'],
    publicationTypes: ['review', 'systematic review'],
  },
  crispr: {
    heading: 'CRISPR-Cas Systems',
    ui: 'D000076675',
    synonyms: ['crispr', 'gene editing', 'crispr-cas9'],
    publicationTypes: ['review'],
  },
};

/** Get MeSH entry by normalized term. */
export function getMeshEntry(term: string): MeshEntry | undefined {
  const normalized = term.toLowerCase().trim();
  // Direct match
  if (MESH_DICTIONARY[normalized]) {
    return MESH_DICTIONARY[normalized];
  }
  // Synonym match
  for (const entry of Object.values(MESH_DICTIONARY)) {
    if (entry.synonyms.some((s) => s.toLowerCase() === normalized)) {
      return entry;
    }
  }
  return undefined;
}

// Short abbreviations (ad, asa, cva, dm, htn, mdd, mi, pd, rct, slr, ...) need a whole-word
// match — plain substring matching also hits unrelated words that merely contain the
// letters, e.g. "mi" inside "microbiome" or "pd" inside "expand".
function matchesMeshTerm(lowerQuery: string, term: string): boolean {
  return term.length <= 3
    ? new RegExp(`\\b${term}\\b`, 'i').test(lowerQuery)
    : lowerQuery.includes(term);
}

/** Find MeSH terms in a query string. */
export function findMeshTermsInQuery(query: string): string[] {
  const terms: string[] = [];
  const lowerQuery = query.toLowerCase();

  for (const [key, entry] of Object.entries(MESH_DICTIONARY)) {
    if (matchesMeshTerm(lowerQuery, key)) {
      terms.push(entry.heading);
      continue;
    }
    for (const synonym of entry.synonyms) {
      if (matchesMeshTerm(lowerQuery, synonym.toLowerCase())) {
        terms.push(entry.heading);
        break;
      }
    }
  }
  return [...new Set(terms)];
}

/** Get all synonyms for a MeSH heading. */
export function getMeshSynonyms(heading: string): string[] {
  const entry = MESH_DICTIONARY[heading.toLowerCase()];
  return entry ? [...entry.synonyms] : [];
}

/** Format a validated MeSH entry as a PubMed field clause (never empty). */
export function formatMeshClause(entry: MeshEntry): string {
  const heading = entry.heading.trim();
  if (heading.length === 0) {
    throw new Error('MeSH entry has empty heading');
  }
  return `"${heading}"[MeSH Terms]`;
}

/** Build MeSH field tag for PubMed query from a heading or dictionary key/synonym. */
export function meshFieldTag(heading: string): string {
  const entry = getMeshEntry(heading);
  if (entry) return formatMeshClause(entry);

  const normalizedHeading = heading.trim().toLowerCase();
  for (const dictEntry of Object.values(MESH_DICTIONARY)) {
    if (dictEntry.heading.toLowerCase() === normalizedHeading) {
      return formatMeshClause(dictEntry);
    }
  }
  return '';
}
