# Third-Party Notices and Attribution

> Generated deterministically by `pnpm run notices:generate` (`scripts/generate-third-party-notices.mjs`).
> Verified in CI by `pnpm run check:licenses` (`scripts/check-license-compliance.mjs`) and copied into `dist/` by `pnpm run build`.

## 1. Project License and Historical Grants

- **Project license:** [Apache License, Version 2.0](./LICENSE) (`Copyright 2024-2026 qnbs`).
- **Prior MIT grants:** Tagged releases through `v0.4.7` were distributed under the MIT License. Relicensing subsequent development to Apache-2.0 preserves and does not revoke prior MIT grants on earlier releases.
- **Dual-licensed runtime election:** `dompurify` (`(MPL-2.0 OR Apache-2.0)`) is used and redistributed under the **Apache-2.0** license option.

## 2. Software Licensing vs. Research Content & Provider Terms

The Apache-2.0 license applies **only to the AI Research Orchestrator software** and its first-party assets:

- **Biomedical literature & metadata:** Retrieved titles, abstracts, MeSH terms, and bibliographic records from **NCBI PubMed (E-utilities)** and preprint records from **Europe PMC** (EMBL-EBI) remain subject to their respective authors, publishers, copyright holders, preprint server licenses, NCBI terms of use, and Europe PMC terms of use. Records saved from arXiv by earlier releases remain subject to arXiv license terms. This repository does not bundle copyrighted full-text papers.
- **AI providers & model outputs:** Prompts and outputs sent to or returned by user-configured providers (Google Gemini, OpenAI, Anthropic, OpenRouter-compatible proxies, or local Ollama models) are governed by the respective provider and model terms.
- **User-authored research data:** Local Knowledge Base collections, custom tags, notes, and exports stored in browser IndexedDB remain the user’s own data.

## 3. First-Party Assets & Eliminated External Third-Party Assets

- **App icons (`public/icons/*`):** First-party original SVG (`public/icons/app-icon.svg`) and raster derivatives generated via `scripts/generate-pwa-icons.mjs`.
- **UI icons (`src/components/icons/*`):** Inline React SVG components combining first-party icons, Heroicons v2 outline paths (`Copyright (c) Tailwind Labs, Inc.`, MIT License) and three Lucide paths (`BrainIcon`, `CitationIcon`, `DnaIcon`; `Copyright (c) 2026 Lucide Icons and Contributors`, ISC License). Full license texts are in Section 7. No icon package is bundled.
- **Typography:** Native OS system font stacks (`system-ui`, `ui-sans-serif`, `ui-serif`, `ui-monospace`). External **Google Fonts CDN** links (`fonts.googleapis.com`, `fonts.gstatic.com`) were removed to eliminate third-party font runtime requests and licensing dependencies; enforced by `scripts/check-no-cdn-scripts.mjs` with an empty CDN allowlist.
- **PDF exports (`src/services/exportPdf.ts`):** Uses PDF Standard-14 built-in `helvetica` (no embedded third-party font binaries).
- **Educational demo corpus (`src/services/nonAi/sampleData.ts`):** First-party synthetic educational fixtures only (`demo:*` IDs; ADR 0016).

## Vendored Static Runtime Assets (Workbox v7.4.1)

Self-hosted service-worker modules copied from the `workbox-*` packages via `scripts/copy-workbox.mjs` (zero runtime CDN fetches):

- `public/workbox-v7.4.1/workbox-sw.js`
- `public/workbox-v7.4.1/workbox-core.prod.js`
- `public/workbox-v7.4.1/workbox-routing.prod.js`
- `public/workbox-v7.4.1/workbox-strategies.prod.js`
- `public/workbox-v7.4.1/workbox-cacheable-response.prod.js`
- `public/workbox-v7.4.1/workbox-expiration.prod.js`
- `public/workbox-v7.4.1/workbox-precaching.prod.js`

- **License:** MIT (`Copyright 2018 Google LLC`)
- **Source packages:** `workbox-sw`, `workbox-core`, `workbox-routing`, `workbox-strategies`, `workbox-precaching`, `workbox-cacheable-response`, `workbox-expiration` (version `7.4.1`)

```text
Copyright 2018 Google LLC

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## 4. Preserved Upstream Apache-2.0 `NOTICE` Files

### `dexie@4.4.6` (`Apache-2.0`)

```text
Dexie.js

Copyright (c) 2014-2017 David Fahlander

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

## 5. Dev/Build-Only Tooling (Not Distributed)

Except for the self-hosted `workbox-*` modules explicitly documented in the Vendored Static Runtime Assets section above, development, test, and build-time packages in `devDependencies` are **not bundled into `dist/`** or distributed to end users. For supply-chain transparency, notable non-permissive licenses present strictly in non-distributed dev/build tooling include:

- `@img/sharp-libvips-*` (`LGPL-3.0-or-later`) — local/build-time PNG icon rasterization via `sharp`
- `sentry` (`FSL-1.1-Apache-2.0`) — transitive dependency of `@codecov/vite-plugin` (CI bundle analytics only)
- `@axe-core/playwright`, `axe-core`, `lightningcss` (`MPL-2.0`) — E2E accessibility testing and CSS compilation
- `caniuse-lite` (`CC-BY-4.0`) — build-time PostCSS/Autoprefixer browser support database

## 6. Distributed Runtime npm Dependencies (125 packages)

SPDX license summary across all distributed runtime packages (100% permissive / Apache-2.0 compatible):

- `MIT`: 88
- `BSD-3-Clause`: 12
- `ISC`: 11
- `Apache-2.0`: 9
- `(MIT AND Zlib)`: 1
- `(MPL-2.0 OR Apache-2.0)`: 1
- `0BSD`: 1
- `MIT AND ISC`: 1
- `Unlicense`: 1

| Package                          | Version            | SPDX License              | Copyright / Author                                                                               | Homepage                                                                                           |
| -------------------------------- | ------------------ | ------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `@anthropic-ai/sdk`              | `0.131.0`          | `MIT`                     | Copyright 2023 Anthropic, PBC.                                                                   | https://github.com/anthropics/anthropic-sdk-typescript#readme                                      |
| `@babel/runtime`                 | `7.28.6, 7.29.7`   | `MIT`                     | Copyright (c) 2014-present Sebastian McKenzie and other contributors                             | https://babel.dev/docs/en/next/babel-runtime                                                       |
| `@google/genai`                  | `2.32.0`           | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/googleapis/js-genai#readme                                                      |
| `@protobufjs/aspromise`          | `1.1.2`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/base64`             | `1.1.2`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/codegen`            | `2.0.5`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/eventemitter`       | `1.1.1`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/fetch`              | `1.1.1`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/float`              | `1.0.2`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/path`               | `1.1.2`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/pool`               | `1.1.0`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/dcodeIO/protobuf.js#readme                                                      |
| `@protobufjs/utf8`               | `1.1.2`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://github.com/protobufjs/protobuf.js#readme                                                   |
| `@reduxjs/toolkit`               | `2.16.0`           | `MIT`                     | Copyright (c) 2018 Mark Erikson                                                                  | https://redux-toolkit.js.org                                                                       |
| `@stablelib/base64`              | `1.0.1`            | `MIT`                     | Copyright (C) 2016 Dmitry Chestnykh                                                              | https://github.com/StableLib/stablelib/tree/master/packages/base64                                 |
| `@standard-schema/spec`          | `1.1.0`            | `MIT`                     | Copyright (c) 2024 Colin McDonnell                                                               | https://standardschema.dev                                                                         |
| `@standard-schema/utils`         | `0.3.0`            | `MIT`                     | Copyright (c) 2024 Fabian Hiller                                                                 | https://github.com/standard-schema/standard-schema#readme                                          |
| `@tanstack/react-virtual`        | `3.15.4`           | `MIT`                     | Copyright (c) 2021-present Tanner Linsley                                                        | https://tanstack.com/virtual                                                                       |
| `@tanstack/virtual-core`         | `3.22.2`           | `MIT`                     | Copyright (c) 2021-present Tanner Linsley                                                        | https://tanstack.com/virtual                                                                       |
| `@types/d3-array`                | `3.2.2`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-array                      |
| `@types/d3-color`                | `3.1.3`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-color                      |
| `@types/d3-ease`                 | `3.0.2`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-ease                       |
| `@types/d3-interpolate`          | `3.0.4`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-interpolate                |
| `@types/d3-path`                 | `3.1.1`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-path                       |
| `@types/d3-scale`                | `4.0.9`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-scale                      |
| `@types/d3-shape`                | `3.1.8`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-shape                      |
| `@types/d3-time`                 | `3.0.4`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-time                       |
| `@types/d3-timer`                | `3.0.2`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/d3-timer                      |
| `@types/node`                    | `26.6.6`           | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node                          |
| `@types/pako`                    | `2.0.4`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/pako                          |
| `@types/raf`                     | `3.4.3`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/raf                           |
| `@types/retry`                   | `0.12.0`           | `MIT`                     | Copyright (c) Microsoft Corporation. All rights reserved.                                        | https://github.com/DefinitelyTyped/DefinitelyTyped#readme                                          |
| `@types/trusted-types`           | `2.0.7`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/trusted-types                 |
| `@types/use-sync-external-store` | `0.0.6`            | `MIT`                     | Copyright (c) Microsoft Corporation.                                                             | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/use-sync-external-store       |
| `agent-base`                     | `7.1.4`            | `MIT`                     | Copyright (c) 2013 Nathan Rajlich <nathan@tootallnate.net>                                       | https://github.com/TooTallNate/proxy-agents#readme                                                 |
| `base64-arraybuffer`             | `1.0.2`            | `MIT`                     | Copyright (c) 2012 Niklas von Hertzen                                                            | https://github.com/niklasvh/base64-arraybuffer                                                     |
| `base64-js`                      | `1.5.1`            | `MIT`                     | Copyright (c) 2014 Jameson Little                                                                | https://github.com/beatgammit/base64-js                                                            |
| `bignumber.js`                   | `9.3.1`            | `MIT`                     | Copyright © `<2025>` `Michael Mclaughlin`                                                        | https://github.com/MikeMcl/bignumber.js#readme                                                     |
| `buffer-equal-constant-time`     | `1.0.1`            | `BSD-3-Clause`            | Copyright (c) 2013, GoInstant Inc., a salesforce.com company                                     | https://github.com/goinstant/buffer-equal-constant-time#readme                                     |
| `canvg`                          | `3.0.11`           | `MIT`                     | Copyright (c) 2010 - present Gabe Lerner (gabelerner@gmail.com) - https://github.com/canvg/canvg | https://github.com/canvg/canvg#readme                                                              |
| `clsx`                           | `2.1.1`            | `MIT`                     | Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)                               | https://github.com/lukeed/clsx#readme                                                              |
| `core-js`                        | `3.48.0`           | `MIT`                     | Copyright (c) 2013–2025 Denis Pushkarev (zloirock.ru)                                            | https://core-js.io                                                                                 |
| `css-line-break`                 | `2.1.0`            | `MIT`                     | Copyright (c) 2017 Niklas von Hertzen                                                            | https://github.com/niklasvh/css-line-break#readme                                                  |
| `d3-array`                       | `3.2.4`            | `ISC`                     | Copyright 2010-2023 Mike Bostock                                                                 | https://d3js.org/d3-array/                                                                         |
| `d3-color`                       | `3.1.0`            | `ISC`                     | Copyright 2010-2022 Mike Bostock                                                                 | https://d3js.org/d3-color/                                                                         |
| `d3-ease`                        | `3.0.1`            | `BSD-3-Clause`            | Copyright 2010-2021 Mike Bostock                                                                 | https://d3js.org/d3-ease/                                                                          |
| `d3-format`                      | `3.1.2`            | `ISC`                     | Copyright 2010-2026 Mike Bostock                                                                 | https://d3js.org/d3-format/                                                                        |
| `d3-interpolate`                 | `3.0.1`            | `ISC`                     | Copyright 2010-2021 Mike Bostock                                                                 | https://d3js.org/d3-interpolate/                                                                   |
| `d3-path`                        | `3.1.0`            | `ISC`                     | Copyright 2015-2022 Mike Bostock                                                                 | https://d3js.org/d3-path/                                                                          |
| `d3-scale`                       | `4.0.2`            | `ISC`                     | Copyright 2010-2021 Mike Bostock                                                                 | https://d3js.org/d3-scale/                                                                         |
| `d3-shape`                       | `3.2.0`            | `ISC`                     | Copyright 2010-2022 Mike Bostock                                                                 | https://d3js.org/d3-shape/                                                                         |
| `d3-time`                        | `3.1.0`            | `ISC`                     | Copyright 2010-2022 Mike Bostock                                                                 | https://d3js.org/d3-time/                                                                          |
| `d3-time-format`                 | `4.1.0`            | `ISC`                     | Copyright 2010-2021 Mike Bostock                                                                 | https://d3js.org/d3-time-format/                                                                   |
| `d3-timer`                       | `3.0.1`            | `ISC`                     | Copyright 2010-2021 Mike Bostock                                                                 | https://d3js.org/d3-timer/                                                                         |
| `data-uri-to-buffer`             | `4.0.1`            | `MIT`                     | Nathan Rajlich                                                                                   | https://github.com/TooTallNate/node-data-uri-to-buffer                                             |
| `debug`                          | `4.4.3`            | `MIT`                     | Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca>                                      | https://github.com/debug-js/debug#readme                                                           |
| `decimal.js-light`               | `2.5.1`            | `MIT`                     | Copyright (c) 2020 Michael Mclaughlin                                                            | https://github.com/MikeMcl/decimal.js-light#readme                                                 |
| `dexie`                          | `4.4.6`            | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://dexie.org                                                                                  |
| `dompurify`                      | `3.5.1`            | `(MPL-2.0 OR Apache-2.0)` | copyright notice that is included in or attached to the work                                     | https://github.com/cure53/DOMPurify                                                                |
| `ecdsa-sig-formatter`            | `1.0.11`           | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/Brightspace/node-ecdsa-sig-formatter#readme                                     |
| `es-toolkit`                     | `1.45.1`           | `MIT`                     | Copyright (c) 2024 Viva Republica, Inc                                                           | https://es-toolkit.dev                                                                             |
| `eventemitter3`                  | `5.0.4`            | `MIT`                     | Copyright (c) 2014 Arnout Kazemier                                                               | https://github.com/primus/eventemitter3#readme                                                     |
| `extend`                         | `3.0.2`            | `MIT`                     | Copyright (c) 2014 Stefan Thomas                                                                 | https://github.com/justmoon/node-extend#readme                                                     |
| `fast-png`                       | `6.4.0`            | `MIT`                     | Copyright (c) 2015 Michaël Zasso                                                                 | https://github.com/image-js/fast-png#readme                                                        |
| `fast-sha256`                    | `1.3.0`            | `Unlicense`               | Dmitry Chestnykh                                                                                 | https://github.com/dchest/fast-sha256-js#readme                                                    |
| `fetch-blob`                     | `3.2.0`            | `MIT`                     | Copyright (c) 2019 David Frank                                                                   | https://github.com/node-fetch/fetch-blob#readme                                                    |
| `fflate`                         | `0.8.3`            | `MIT`                     | Copyright (c) 2026 Arjun Barrett                                                                 | https://101arrowz.github.io/fflate                                                                 |
| `formdata-polyfill`              | `4.0.10`           | `MIT`                     | Copyright (c) 2016 Jimmy Karl Roland Wärting                                                     | https://github.com/jimmywarting/FormData#readme                                                    |
| `framer-motion`                  | `13.5.0`           | `MIT`                     | Copyright (c) 2018 Framer B.V.                                                                   | —                                                                                                  |
| `gaxios`                         | `7.3.1`            | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/googleapis/google-cloud-node/tree/main/core/packages/gaxios                     |
| `gcp-metadata`                   | `8.1.2`            | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/googleapis/google-cloud-node-core/tree/main/packages/gcp-metadata               |
| `google-auth-library`            | `10.9.1`           | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/googleapis/google-cloud-node/tree/main/core/packages/google-auth-library-nodejs |
| `google-logging-utils`           | `1.1.3, 1.2.0`     | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/googleapis/google-cloud-node/tree/main/core/packages/logging-utils              |
| `has-flag`                       | `4.0.0`            | `MIT`                     | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)                          | https://github.com/sindresorhus/has-flag#readme                                                    |
| `html2canvas`                    | `1.4.1`            | `MIT`                     | Copyright (c) 2012 Niklas von Hertzen                                                            | https://html2canvas.hertzen.com                                                                    |
| `https-proxy-agent`              | `7.0.6`            | `MIT`                     | Copyright (c) 2013 Nathan Rajlich <nathan@tootallnate.net>                                       | https://github.com/TooTallNate/proxy-agents#readme                                                 |
| `immer`                          | `11.1.15, 11.2.15` | `MIT`                     | Copyright (c) 2017 Michel Weststrate                                                             | https://github.com/immerjs/immer#readme                                                            |
| `internmap`                      | `2.0.3`            | `ISC`                     | Copyright 2021 Mike Bostock                                                                      | https://github.com/mbostock/internmap/                                                             |
| `iobuffer`                       | `5.4.0`            | `MIT`                     | Copyright (c) 2015 Michaël Zasso                                                                 | https://github.com/image-js/iobuffer#readme                                                        |
| `json-bigint`                    | `1.0.0`            | `MIT`                     | Copyright (c) 2013 Andrey Sidorov                                                                | https://github.com/sidorares/json-bigint#readme                                                    |
| `json-schema-to-ts`              | `3.1.1`            | `MIT`                     | Copyright (c) 2020 Thomas Aribart                                                                | https://github.com/ThomasAribart/json-schema-to-ts#readme                                          |
| `jspdf`                          | `4.2.1`            | `MIT`                     | Copyright                                                                                        | https://github.com/parallax/jsPDF                                                                  |
| `jwa`                            | `2.0.1`            | `MIT`                     | Copyright (c) 2013 Brian J. Brennan                                                              | https://github.com/brianloveswords/node-jwa#readme                                                 |
| `jws`                            | `4.0.1`            | `MIT`                     | Copyright (c) 2013 Brian J. Brennan                                                              | https://github.com/brianloveswords/node-jws#readme                                                 |
| `long`                           | `5.3.2`            | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/dcodeIO/long.js#readme                                                          |
| `marked`                         | `18.1.3`           | `MIT`                     | Copyright (c) 2018+, MarkedJS (https://github.com/markedjs/)                                     | https://marked.js.org                                                                              |
| `motion-dom`                     | `13.5.0`           | `MIT`                     | Copyright (c) 2024 [Motion](https://motion.dev) B.V.                                             | https://github.com/motiondivision/motion#readme                                                    |
| `motion-utils`                   | `13.5.0`           | `MIT`                     | Copyright (c) 2024 [Motion](https://motion.dev) B.V.                                             | https://github.com/motiondivision/motion#readme                                                    |
| `ms`                             | `2.1.3`            | `MIT`                     | Copyright (c) 2020 Vercel, Inc.                                                                  | https://github.com/vercel/ms#readme                                                                |
| `node-domexception`              | `1.0.0`            | `MIT`                     | Copyright (c) 2021 Jimmy Wärting                                                                 | https://github.com/jimmywarting/node-domexception#readme                                           |
| `node-fetch`                     | `3.3.2`            | `MIT`                     | Copyright (c) 2016 - 2020 Node Fetch Team                                                        | https://github.com/node-fetch/node-fetch                                                           |
| `openai`                         | `7.79.0`           | `Apache-2.0`              | copyright notice that is included in or attached to the work                                     | https://github.com/openai/openai-node#readme                                                       |
| `p-retry`                        | `4.6.2`            | `MIT`                     | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)                          | https://github.com/sindresorhus/p-retry#readme                                                     |
| `pako`                           | `2.1.0`            | `(MIT AND Zlib)`          | Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn                                     | https://github.com/nodeca/pako#readme                                                              |
| `performance-now`                | `2.1.0`            | `MIT`                     | Copyright (c) 2013 Braveg1rl                                                                     | https://github.com/braveg1rl/performance-now                                                       |
| `protobufjs`                     | `7.6.6`            | `BSD-3-Clause`            | Copyright (c) 2016, Daniel Wirtz All rights reserved.                                            | https://protobufjs.github.io/protobuf.js/                                                          |
| `raf`                            | `3.4.1`            | `MIT`                     | Copyright 2013 Chris Dickinson <chris@neversaw.us>                                               | https://github.com/chrisdickinson/raf#readme                                                       |
| `react`                          | `19.3.1`           | `MIT`                     | Copyright (c) Meta Platforms, Inc. and affiliates.                                               | https://react.dev/                                                                                 |
| `react-dom`                      | `19.3.1`           | `MIT`                     | Copyright (c) Meta Platforms, Inc. and affiliates.                                               | https://react.dev/                                                                                 |
| `react-is`                       | `17.0.2`           | `MIT`                     | Copyright (c) Facebook, Inc. and its affiliates.                                                 | https://reactjs.org/                                                                               |
| `react-redux`                    | `9.3.1`            | `MIT`                     | Copyright (c) 2015-present Dan Abramov                                                           | https://github.com/reduxjs/react-redux                                                             |
| `recharts`                       | `3.10.1`           | `MIT`                     | Copyright (c) 2015-present recharts                                                              | https://github.com/recharts/recharts                                                               |
| `redux`                          | `5.0.1`            | `MIT`                     | Copyright (c) 2015-present Dan Abramov                                                           | http://redux.js.org                                                                                |
| `redux-thunk`                    | `3.1.0`            | `MIT`                     | Copyright (c) 2015-present Dan Abramov                                                           | https://github.com/reduxjs/redux-thunk                                                             |
| `regenerator-runtime`            | `0.13.11`          | `MIT`                     | Copyright (c) 2014-present, Facebook, Inc.                                                       | https://github.com/facebook/regenerator/tree/main#readme                                           |
| `reselect`                       | `5.2.0`            | `MIT`                     | Copyright (c) 2015-2018 Reselect Contributors                                                    | https://github.com/reduxjs/reselect#readme                                                         |
| `retry`                          | `0.13.1`           | `MIT`                     | Copyright (c) 2011:                                                                              | https://github.com/tim-kos/node-retry                                                              |
| `rgbcolor`                       | `1.0.1`            | `MIT`                     | Copyright (c) 2016 Stoyan Stefanov, http://phpied.com/                                           | https://github.com/yetzt/node-rgbcolor#readme                                                      |
| `safe-buffer`                    | `5.2.1`            | `MIT`                     | Copyright (c) Feross Aboukhadijeh                                                                | https://github.com/feross/safe-buffer                                                              |
| `scheduler`                      | `0.28.0`           | `MIT`                     | Copyright (c) Meta Platforms, Inc. and affiliates.                                               | https://react.dev/                                                                                 |
| `stackblur-canvas`               | `2.7.0`            | `MIT`                     | Mario Klingemann                                                                                 | http://www.quasimondo.com/StackBlurForCanvas/StackBlurDemo.html                                    |
| `standardwebhooks`               | `1.1.1`            | `MIT`                     | Standard Webhooks                                                                                | https://github.com/standard-webhooks/standard-webhooks/tree/main/libraries/javascript              |
| `supports-color`                 | `7.2.0`            | `MIT`                     | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)                          | https://github.com/chalk/supports-color#readme                                                     |
| `svg-pathdata`                   | `6.0.3`            | `MIT`                     | Copyright © 2017 Nicolas Froidure                                                                | https://github.com/nfroidure/svg-pathdata#readme                                                   |
| `text-segmentation`              | `1.0.3`            | `MIT`                     | Copyright (c) 2021 Niklas von Hertzen                                                            | https://github.com/niklasvh/text-segmentation                                                      |
| `tiny-invariant`                 | `1.3.3`            | `MIT`                     | Copyright (c) 2019 Alexander Reardon                                                             | https://github.com/alexreardon/tiny-invariant#readme                                               |
| `ts-algebra`                     | `2.0.0`            | `MIT`                     | Copyright (c) 2020 Thomas Aribart                                                                | https://github.com/ThomasAribart/ts-algebra#readme                                                 |
| `tslib`                          | `2.8.1`            | `0BSD`                    | Copyright (c) Microsoft Corporation.                                                             | https://www.typescriptlang.org/                                                                    |
| `undici`                         | `7.30.1`           | `MIT`                     | Copyright (c) Matteo Collina and Undici contributors                                             | https://undici.nodejs.org                                                                          |
| `undici-types`                   | `8.9.0`            | `MIT`                     | Copyright (c) Matteo Collina and Undici contributors                                             | https://undici.nodejs.org                                                                          |
| `use-sync-external-store`        | `1.6.0`            | `MIT`                     | Copyright (c) Meta Platforms, Inc. and affiliates.                                               | https://github.com/facebook/react#readme                                                           |
| `utrie`                          | `1.0.2`            | `MIT`                     | Copyright (c) 2021 Niklas von Hertzen                                                            | https://github.com/niklasvh/utrie                                                                  |
| `victory-vendor`                 | `37.3.6`           | `MIT AND ISC`             | Formidable                                                                                       | https://commerce.nearform.com/open-source/victory                                                  |
| `web-streams-polyfill`           | `3.3.3`            | `MIT`                     | Copyright (c) 2024 Mattias Buelens                                                               | https://github.com/MattiasBuelens/web-streams-polyfill#readme                                      |
| `ws`                             | `8.23.1`           | `MIT`                     | Copyright (c) 2011 Einar Otto Stangvik <einaros@gmail.com>                                       | https://github.com/websockets/ws                                                                   |
| `zod`                            | `4.6.6`            | `MIT`                     | Copyright (c) 2025 Colin McDonnell                                                               | https://zod.dev                                                                                    |

## 7. Standard Permissive License Texts for Bundled Runtime Packages

The distributed bundle (`dist/`) combines packages licensed under MIT, ISC, BSD-3-Clause, Apache-2.0, 0BSD, Zlib, and Unlicense. Full Apache-2.0 text is distributed alongside this file in [`LICENSE`](./LICENSE). Standard permissive texts applicable to the packages listed above follow:

### MIT License

```text
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

### ISC License

```text
Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

### BSD 3-Clause License

```text
Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
