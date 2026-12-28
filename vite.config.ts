import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { drawingOnly } from './build/drawing.ts';
import { brand, builtAt, commit, facts, version } from './build/facts.ts';
import { packageFolders, thirdPartyText } from './build/notices.ts';
import { packedText } from './build/packed.ts';
import { instruments, instrumentsOfThePage } from './build/instruments.ts';
import { pieces } from './build/pieces.ts';

// The build is fully relative (base './') so the same files work from a
// GitHub Pages sub-path, from http://localhost and inside a desktop shell.

/**
 * Writes build.json beside the app: which version and commit these files are.
 * The check that runs after publishing reads it from the public link, to be
 * sure that the link serves the build that was just tested and not an older one.
 */
function buildInfo(): Plugin {
  return {
    name: 'reprise-build-info',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build.json',
        source: `${JSON.stringify({ version, commit, builtAt }, null, 2)}\n`,
      });
    },
  };
}

/**
 * The packages the service worker is put together from. It is written after
 * the app's own bundle, so they are named here; a browser test compares this
 * list with the names the finished worker carries.
 */
const SERVICE_WORKER_PACKAGES = [
  'workbox-core',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
];

/** Writes licences/third-party.txt: every package whose code is built into the app, with its licence. */
function thirdPartyNotices(): Plugin {
  return {
    name: 'reprise-third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const ids = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? f.moduleIds : []));
      const folders = packageFolders(ids);
      for (const name of SERVICE_WORKER_PACKAGES)
        folders.add(join(process.cwd(), 'node_modules', name).replaceAll('\\', '/'));
      this.emitFile({
        type: 'asset',
        fileName: 'licences/third-party.txt',
        source: thirdPartyText(folders),
      });
    },
  };
}

export default defineConfig({
  base: './',
  define: { ...facts('web'), __INSTRUMENTS__: JSON.stringify(instrumentsOfThePage()) },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  // (The server for developers packs a library by itself before it hands it out.)
  optimizeDeps: { rolldownOptions: { plugins: [drawingOnly()] } },
  plugins: [
    drawingOnly(),
    packedText(),
    pieces(),
    instruments(),
    buildInfo(),
    thirdPartyNotices(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.svg', 'icons/*.png', 'worklets/*.js'],
      manifest: {
        name: brand.name,
        short_name: brand.shortName,
        description: brand.description,
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: brand.backgroundColor,
        theme_color: brand.themeColor,
        categories: ['music', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // woff2: the typefaces of the Folio looks, so that they are there without a connection.
        // flac: the piano's recordings, for the same reason.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest,wasm,bin,woff2,txt,flac}'],
        // The instruments beside the piano are fetched when a piece needs one, and kept from then on.
        globIgnores: ['pieces/**', 'instruments/**'],
        runtimeCaching: [
          {
            urlPattern: /\/instruments\/[^/]+\.(flac|mp3)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'reprise-instruments-v1' },
          },
        ],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
  },
});
