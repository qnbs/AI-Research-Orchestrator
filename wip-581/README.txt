Unfinished drafts for #577 follow-ups and #581. Never merge this folder; delete it when the drafts are used.
Nothing in here has been run yet, except where noted.

apply.py                  Applies the documentation, help texts, model age warning and conformance test. Run it once in the
                          repository root on a branch from feat/openrouter-runs-580; set S to the folder with the drafts
                          (without the .txt ending).
modelCatalogAge.mjs       Goes to scripts/lib/ (apply.py copies it).
openRouterMocks.ts        Goes to src/test/e2e/fixtures/. Export QUERY_GEN_JSON and RANKING_JSON from networkMocks.ts.
spec-part.ts              Append to src/test/e2e/provider-flow.spec.ts and add the imports it needs.
shots.config.ts, or-shots.spec.ts   Pictures of settings and a report, light and dark. Do not commit; adjust the paths.
ApiKeySettings.test.tsx   For #579: must pass before and after "simplify.py 579".
simplify.py               "simplify.py 579" on the branch of #579 and "simplify.py 580" on the branch of #580 (CodeScene
                          findings). The part for 578 is already applied.
pr578.md .. pr580.md      Texts for the pull requests.
