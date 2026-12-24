// Derive base from this worker's URL so root (dev) and /AI-Research-Orchestrator/ (GH Pages) stay aligned with register-sw.js.
// e.g. /sw.js → '' ; /AI-Research-Orchestrator/sw.js → '/AI-Research-Orchestrator'
const BASE_PATH = self.location.pathname.replace(/\/[^/]*$/, '').replace(/\/$/, '') || '';

// Self-hosted Workbox (ADR 0004/WS-B): no CDN dependency at runtime. Files
// copied from the workbox-* npm packages via scripts/copy-workbox.mjs
// (pnpm run workbox:copy) - re-run that script and bump WORKBOX_VERSION
// together when upgrading.
const WORKBOX_VERSION = '7.4.1';
importScripts(`${BASE_PATH}/workbox-v${WORKBOX_VERSION}/workbox-sw.js`);
workbox.setConfig({
  debug: false,
  modulePathPrefix: `${BASE_PATH}/workbox-v${WORKBOX_VERSION}`,
});

// Bump on any change to what gets cached or how - activate-time cleanup
// below removes every runtime cache from a previous version.
const CACHE_VERSION = 'v5';
const CACHE_NAMES = {
  pubmedApi: `pubmed-api-cache-${CACHE_VERSION}`,
  staticResources: `static-resources-${CACHE_VERSION}`,
  images: `image-cache-${CACHE_VERSION}`,
};
// Retired runtime cache base names whose historical versions (bare or -vN)
// should be purged on activate after removing external Google Fonts CDN routes.
const RETIRED_CACHE_BASE_NAMES = ['google-fonts-stylesheets', 'google-fonts-webfonts'];
// Base names (without version) - used to recognize a previous version of one
// of our own runtime caches without also touching Workbox's own precache
// (versioned separately by workbox.precaching.cleanupOutdatedCaches()).
const CACHE_BASE_NAMES = [
  ...Object.keys(CACHE_NAMES).map((key) => CACHE_NAMES[key].replace(/-v[^-]*$/, '')),
  'pages-cache',
  ...RETIRED_CACHE_BASE_NAMES,
];

// Exact-or-subdomain host match — a plain `.includes(domain)` also matches
// `evil-ncbi.nlm.nih.gov.attacker.example`, since the substring can appear anywhere in the URL.
function isHost(hostname, domain) {
    return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** Credential-like query params must never be persisted in Cache Storage keys. */
const CREDENTIAL_QUERY_PATTERN = /(?:^|[?&])(api_key|key|token|authorization)=/i;

function urlHasCredentialQuery(url) {
    return CREDENTIAL_QUERY_PATTERN.test(url.search);
}

function isNcbiHost(hostname) {
    return isHost(hostname, 'ncbi.nlm.nih.gov');
}

// Matches this SW's own cache names exactly - `<base>` (pre-versioning) or
// `<base>-v<digits>` (any past/future CACHE_VERSION) - never a same-prefixed
// but unrelated cache. A plain `startsWith(`${base}-v`)` also matches
// `pages-cache-victim` (base "pages-cache" + "-v" + "ictim"), which isn't
// one of ours at all.
function isOwnedCacheName(key, base) {
    const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return key === base || new RegExp(`^${escapedBase}-v[0-9]+$`).test(key);
}

if (workbox) {
    // Take control of already-open clients once activated, but activation
    // itself waits for an explicit message from the page (see the `message`
    // listener below) rather than skipping the waiting phase unconditionally -
    // an unconditional skipWaiting() silently hot-swaps the SW under an
    // already-open tab, which can serve a new SW's fetch handlers against a
    // page still running the old JS bundle in memory.
    workbox.core.clientsClaim();

    // Cleanup old caches from previous versions
    workbox.precaching.cleanupOutdatedCaches();

    const { registerRoute, setCatchHandler } = workbox.routing;
    const { NetworkFirst, CacheFirst, StaleWhileRevalidate, NetworkOnly } = workbox.strategies;
    const { CacheableResponsePlugin } = workbox.cacheableResponse;
    const { ExpirationPlugin } = workbox.expiration;

    // Prefer live navigation. Only the active worker's revision of index.html
    // may boot offline, even while the next deployment is waiting to activate.
    registerRoute(({ request }) => request.mode === 'navigate', new NetworkOnly());

    // Vite supplies hashed assets. The deployment step versions the remaining
    // files so Workbox retains the old shell until the new worker activates.
    const shellFiles = /* offline-shell */ [];
    const revision = '__SHELL_REVISION__';
    workbox.precaching.precacheAndRoute([
        ...shellFiles.map((file) => ({ url: `${BASE_PATH}/${file}`, revision: null })),
        ...['index.html', 'manifest.json', 'register-sw.js'].map((file) => ({
            url: `${BASE_PATH}/${file}`,
            revision,
        })),
    ]);

    // --- 2. Critical Data (PubMed API) ---
    // Credential-free requests: NetworkFirst cache for offline resilience.
    registerRoute(
        ({ url }) => isNcbiHost(url.hostname) && !urlHasCredentialQuery(url),
        new NetworkFirst({
            cacheName: CACHE_NAMES.pubmedApi,
            networkTimeoutSeconds: 5,
            plugins: [
                new CacheableResponsePlugin({ statuses: [200] }),
                new ExpirationPlugin({
                    maxEntries: 200,
                    maxAgeSeconds: 60 * 60 * 24 * 7, // 1 week
                    purgeOnQuotaError: true,
                }),
            ],
        })
    );

    // NCBI requests bearing api_key (or similar) bypass Cache Storage entirely.
    registerRoute(
        ({ url }) => isNcbiHost(url.hostname) && urlHasCredentialQuery(url),
        new NetworkOnly(),
    );

    // --- 3. Local Static Assets ---
    registerRoute(
        ({ request, url }) =>
            url.origin === self.location.origin &&
            (request.destination === 'script' ||
             request.destination === 'style' ||
             request.destination === 'manifest' ||
             url.pathname.endsWith('.json')),
        new StaleWhileRevalidate({
            cacheName: CACHE_NAMES.staticResources,
        })
    );

    // --- 5. Images ---
    registerRoute(
        ({ request }) => request.destination === 'image',
        new CacheFirst({
            cacheName: CACHE_NAMES.images,
            plugins: [
                new ExpirationPlugin({
                    maxEntries: 100,
                    maxAgeSeconds: 60 * 60 * 24 * 30,
                    purgeOnQuotaError: true,
                }),
            ],
        })
    );

    setCatchHandler(async ({ event }) => {
        if (event.request.mode === 'navigate') {
            const cached = await workbox.precaching.matchPrecache(`${BASE_PATH}/index.html`);
            if (cached) return cached;
        }
        return Response.error();
    });

    // An unavailable optional icon must not prevent shell installation.
    self.addEventListener('install', (event) => {
        // `?v=2` as in manifest.json: Chrome shows a new app icon only under a new address.
        const icons = ['icon-192.png?v=2', 'icon-512.png?v=2', 'maskable-512.png?v=2',
            'apple-touch-icon.png?v=2', 'app-icon.svg?v=2', 'favicon.svg'];
        event.waitUntil(
            caches.open(CACHE_NAMES.images).then((cache) =>
                Promise.allSettled(icons.map((icon) =>
                    // Images are cache-first for 30 days, so never seed them from the HTTP cache.
                    cache.add(new Request(`${BASE_PATH}/icons/${icon}`, { cache: 'reload' }))
                )),
            ),
        );
    });

    // --- Prune stale versions of our own runtime caches on activate ---
    // Covers both a previously-versioned name (`<base>-v<n>`, from a future
    // version bump) AND the bare pre-versioning name (`<base>` exactly, e.g.
    // `pages-cache` from before CACHE_VERSION existed at all) - anyone with
    // this PWA already installed still has those six unversioned caches
    // sitting around, and they'd otherwise survive every activate forever.
    self.addEventListener('activate', (event) => {
        const currentNames = new Set(Object.values(CACHE_NAMES));
        event.waitUntil(
            caches.keys().then(async (keys) => {
                await Promise.all(
                    keys
                        .filter(
                            (key) =>
                                CACHE_BASE_NAMES.some((base) => isOwnedCacheName(key, base)) &&
                                !currentNames.has(key),
                        )
                        .map((key) => caches.delete(key)),
                );

                // Remove legacy PubMed cache entries that embedded credentials in request URLs.
                const pubmedCacheName = CACHE_NAMES.pubmedApi;
                const pubmedCache = await caches.open(pubmedCacheName);
                const requests = await pubmedCache.keys();
                await Promise.all(
                    requests.map(async (request) => {
                        try {
                            const reqUrl = new URL(request.url);
                            if (urlHasCredentialQuery(reqUrl)) {
                                await pubmedCache.delete(request);
                            }
                        } catch (_err) {
                            // Skip malformed cache keys without deleting unrelated entries.
                        }
                    }),
                );
            }),
        );
    });

    // --- Update flow: wait for the page to explicitly ask before activating ---
    // register-sw.js shows an "update available" banner (UpdateAvailableBanner)
    // once a new worker reaches the `installed` state with an existing
    // controller present; its "Reload" button postMessages this, and the page
    // reloads once on the resulting `controllerchange`.
    self.addEventListener('message', (event) => {
        // A service worker can only ever be controlled by same-origin clients
        // (registration itself requires a same-origin scope), so this is
        // defense-in-depth rather than a reachable cross-origin path - but it's
        // what CodeQL's js/missing-origin-check rule expects regardless.
        if (event.origin !== self.location.origin) return;
        if (event.data && event.data.type === 'SKIP_WAITING') {
            self.skipWaiting();
        }
    });

    // Dexie remains the offline source of truth for saved research reports (ADR 0004).

} else {
    console.error('Workbox failed to load inside Service Worker.');
}
