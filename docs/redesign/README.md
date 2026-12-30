# Direction for the redesign (#609)

This folder is a proposal. It is never merged and contains no app code.

Open `sketch/index.html` in a browser. The bar at the bottom right switches view, theme, language and typeface and is not part of the design.

## What is real and what is not

- All articles are real PubMed records, read on 2026-12-30. Passages are quoted word for word, cuts are marked with […].
- "467 found" is the real number of matches for the shown search words on that day. The 8 articles were picked by hand.
- The report text and the marks "supports" and "contradicts" were written for this sketch, not by the app.
- The label "No year" is shown on a real article whose year was removed for the test. The 43 percent of Chapuy 1992 are shown as the ratio 0.57 in direction B.
- Filters, search, export and saving are drawn only.

## Today, seen as a researcher

Question asked in the published app without a key: "Does vitamin D supplementation prevent fractures and falls in older adults?"

1. A click on `[1]` jumps 1,259 px down to the reference list. The abstract is in another section further down, shortened. The passage is not shown anywhere.
2. The app already computes supporting and contradicting evidence per article (`src/lib/claimEvidenceMatcher.ts`) and stores passages (`evidenceSnippets`). `validateClaimAgainstCorpus` drops the relation, and no view shows the passage.
3. Retracted articles are not recognized, although PubMed marks them ("Retracted Publication").
4. The yellow note about demo data lies half transparent over the text while scrolling.
5. The animated background costs so much without a graphics card that a screenshot of the first page ran into an 8 second limit.

## Two directions for the report

|        | A: Under the lens                                              | B: The line of no effect                                                                                                 |
| ------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Idea   | An article to read. Each sentence opens down to its passages   | The evidence as one drawing, as doctors know it from forest plots                                                        |
| Strong | Works for every question. Contradiction is visible in the text | Agreement and dispute are visible at a glance, without reading                                                           |
| Weak   | Needs reading                                                  | Only for questions about an effect with ratios in the abstract. Looks like a pooled analysis, although nothing is pooled |
| Needs  | The relation per source, which is computed already             | Safe extraction of ratios and intervals, which does not exist yet                                                        |

**Recommendation:** A for the whole app. B later as an extra block inside A, shown only when at least three sources state a ratio with an interval.

## Reading typeface

Upright, weights 400 to 700 in one file, same set of 540 to 600 characters. An italic would add about the same again and is not included.

|                | Size  | License | Signs missing from the set |
| -------------- | ----- | ------- | -------------------------- |
| Source Serif 4 | 65 KB | OFL     | ⁻                          |
| Literata       | 56 KB | OFL     | ⁻                          |
| STIX Two Text  | 53 KB | OFL     | ≥ ≤ ≈ ≠ ∞                  |

**Recommendation:** Source Serif 4. Its figures are clear and it stays sober. Literata is warmer and closer to a book. STIX is the face of many journals, but ≥ and ≤ would come from another font. The missing ⁻ can be set as a normal minus in superscript.

## Checked

96 states (all sketches, German and English, at 1440, 768, 390 and 320 px): no sideways scrolling, one `h1` each, targets of at least 24 px except links inside a sentence. Text contrast of the pairs in use is at least 4.6:1 in all three themes.

**Not checked:** real phones, Firefox and Safari, screen readers, print, 200 percent zoom, a thousand entries. The states empty, loading, failed and offline follow with their views (#611 to #614).

See [every action the app offers today](actions-today.md).
