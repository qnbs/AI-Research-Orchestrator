import { readFileSync, writeFileSync } from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import { codecovVitePlugin } from '@codecov/vite-plugin';
import {
  buildBaseHrefTag,
  DEFAULT_GH_PAGES_BASE,
  normalizeBasePath,
} from './src/lib/deploymentConfig';
import { offlineShellFiles } from './scripts/lib/offlineShell.mjs';
import { buildDefineConstants } from './scripts/build-meta.mjs';

// Vendor chunk assignment by package name. Rolldown (Vite 8's default bundler) only supports
// the function form of manualChunks, not the object-shorthand form Rollup itself accepts -
// this replicates the same package -> chunk mapping. Kept as a manualChunks function (still
// the pattern Vite's own scaffolding templates ship) rather than rewritten against Rolldown's
// newer declarative build.rolldownOptions.output.codeSplitting.groups API, which uses a
// different test-pattern-matching model - not needed just to stay off the deprecated
// rollupOptions alias, which is the only part of this that was actually deprecated.
const VENDOR_CHUNKS: Record<string, string> = {
  react: 'vendor-react',
  'react-dom': 'vendor-react',
  'react-redux': 'vendor-redux',
  '@reduxjs/toolkit': 'vendor-redux',
  recharts: 'vendor-charts',
  'framer-motion': 'vendor-motion',
};

function manualChunks(id: string): string | undefined {
  const marker = 'node_modules/';
  // Rolldown may hand back native Windows paths (backslashes) on that platform; normalize
  // before matching or every id fails the lookup and vendor chunking silently no-ops there.
  const normalizedId = id.replaceAll('\\', '/');
  const idx = normalizedId.lastIndexOf(marker);
  if (idx === -1) return undefined;
  const rest = normalizedId.slice(idx + marker.length);
  const segments = rest.split('/');
  const pkg = segments[0].startsWith('@') ? `${segments[0]}/${segments[1]}` : segments[0];
  return VENDOR_CHUNKS[pkg];
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const isProduction = mode === 'production';
  const enableBundleReport = env.ANALYZE === '1' || process.env.ANALYZE === '1';

  const basePath = isProduction
    ? normalizeBasePath(env.VITE_BASE_PATH, DEFAULT_GH_PAGES_BASE)
    : '/';

  return {
    // Configurable via VITE_BASE_PATH (default: GitHub Pages subpath in production)
    base: basePath,

    server: {
      port: 3000,
      host: '0.0.0.0',
    },

    plugins: [
      react(),
      {
        name: 'inject-base-href',
        // Single source of truth for register-sw.js's scope: the same `basePath`
        // this config already uses for `base` (asset URL rewriting) below. Runs in
        // both `vite dev` (basePath '/') and `vite build` (e.g. GitHub Pages
        // subpath), so the two can never drift apart again (see ADR 0004).
        transformIndexHtml() {
          return [buildBaseHrefTag(basePath)];
        },
      },
      {
        name: 'precache-offline-shell',
        apply: 'build',
        writeBundle({ dir }, bundle) {
          if (!dir) throw new Error('Missing build directory for offline shell');
          const worker = readFileSync('public/sw.js', 'utf8');
          const marker = '/* offline-shell */ []';
          if (!worker.includes(marker)) throw new Error('Missing offline shell marker');
          const files = offlineShellFiles(bundle);
          writeFileSync(
            path.join(dir, 'sw.js'),
            worker.replace(marker, () => JSON.stringify(files)),
          );
        },
      },
      ...(enableBundleReport
        ? [
            visualizer({
              filename: 'dist/stats.html',
              gzipSize: true,
              brotliSize: true,
              open: false,
              template: 'treemap',
            }),
          ]
        : []),
      // Last plugin: Codecov Bundle Analysis. Uploads only when CODECOV_TOKEN
      // is set (CI Production Build). Never use VITE_* for this token.
      // codecovVitePlugin returns a plugin array — spread it into Vite's list.
      ...codecovVitePlugin({
        enableBundleAnalysis: process.env.CODECOV_TOKEN !== undefined,
        bundleName: 'ai-research-orchestrator',
        uploadToken: process.env.CODECOV_TOKEN,
      }),
    ],

    // Remove API key from build - it's now handled securely via user input
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      ...buildDefineConstants(),
    },

    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },

    build: {
      // Optimize for production
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: isProduction,
          drop_debugger: isProduction,
        },
      },

      // Code splitting for better caching. rolldownOptions (not the deprecated rollupOptions
      // alias) is Vite 8's native key for this - see the manualChunks comment above.
      rolldownOptions: {
        output: {
          manualChunks,
          // Asset hashing for cache busting
          assetFileNames: 'assets/[name]-[hash][extname]',
          chunkFileNames: 'chunks/[name]-[hash].js',
          entryFileNames: 'js/[name]-[hash].js',
        },
      },

      // Generate source maps for debugging (optional in production)
      sourcemap: !isProduction,

      // Soft budget: warn when individual chunks exceed 500 kB (P1-1)
      chunkSizeWarningLimit: 500,
    },

    // PWA and performance optimizations
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-redux',
        '@reduxjs/toolkit',
        'framer-motion',
        'recharts',
      ],
    },
  };
});
