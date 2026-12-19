import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import brand from './brand.json' with { type: 'json' };

// The build is fully relative (base './') so the same files work from a
// GitHub Pages sub-path, from http://localhost and inside a desktop shell.

const version = process.env.npm_package_version ?? '0.0.0';
const builtAt = new Date().toISOString();
// Set by GitHub Actions. A build made by hand has no commit to name.
const commit = process.env.GITHUB_SHA ?? '';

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

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_TIME__: JSON.stringify(builtAt),
    __BUILD_COMMIT__: JSON.stringify(commit),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    buildInfo(),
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
