import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import brand from './brand.json' with { type: 'json' };

// The build is fully relative (base './') so the same files work from a
// GitHub Pages sub-path, from http://localhost and inside a desktop shell.
// REPRISE_HOLDING=1 builds the holding page instead of the app: what the
// public link serves until the app is finished. Its service worker removes
// itself and its caches, so that the finished app is picked up on the first
// visit after it is published.
const holding = process.env.REPRISE_HOLDING === '1';

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __HOLDING__: JSON.stringify(holding),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      selfDestroying: holding,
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
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest,wasm,bin}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
  },
});
