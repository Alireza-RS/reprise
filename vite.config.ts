import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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
// Where the code of this copy is kept. A copy built in someone's own fork names that fork.
const source =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : brand.source;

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

/** Licences under which other people's code may be built into the app. */
const ALLOWED_LICENCES = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD'];

/** The licence text a package came with: a file of its own or, failing that, the section of its README. */
function licenceText(folder: string): string | null {
  const names = readdirSync(folder);
  const file = names.find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  if (file) return readFileSync(join(folder, file), 'utf8').trim();
  const readme = names.find((f) => /^readme(\.|$)/i.test(f));
  if (!readme) return null;
  const text = readFileSync(join(folder, readme), 'utf8');
  const heading = /^#+\s*licen[cs]e\s*$/im.exec(text);
  if (!heading) return null;
  const rest = text.slice(heading.index + heading[0].length);
  const next = /^#+\s/m.exec(rest);
  const section = (next ? rest.slice(0, next.index) : rest).trim();
  // A whole licence, not a line that only names one.
  return section.length > 200 ? section : null;
}

/**
 * Writes licences/third-party.txt: every package whose code is built into the
 * app, with its version, its licence and the licence text it came with. The
 * list is read from the finished bundle, so a package added later cannot be
 * left out. A package under a licence that is not on the list above, or with
 * no licence text, stops the build.
 */
function thirdPartyNotices(): Plugin {
  return {
    name: 'reprise-third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const folders = new Set<string>();
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        for (const id of file.moduleIds) {
          const path = id.replace(/^\0/, '').split('?')[0]!.replaceAll('\\', '/');
          const at = path.lastIndexOf('/node_modules/');
          if (at < 0) continue;
          const parts = path.slice(at + '/node_modules/'.length).split('/');
          const name = parts[0]!.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]!;
          folders.add(`${path.slice(0, at)}/node_modules/${name}`);
        }
      }
      for (const name of SERVICE_WORKER_PACKAGES)
        folders.add(join(process.cwd(), 'node_modules', name).replaceAll('\\', '/'));
      const entries: string[] = [];
      for (const folder of [...folders].sort()) {
        const manifest = join(folder, 'package.json');
        if (!existsSync(manifest)) this.error(`No package.json in ${folder}`);
        const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as {
          name: string;
          version: string;
          license?: string;
          homepage?: string;
        };
        if (!pkg.license || !ALLOWED_LICENCES.includes(pkg.license))
          this.error(
            `${pkg.name} is under "${pkg.license ?? 'no licence'}", which is not one of ${ALLOWED_LICENCES.join(', ')}`,
          );
        const text = licenceText(folder);
        if (!text) this.error(`${pkg.name} comes with no licence text`);
        // The Apache licence asks that a package's NOTICE file travels with it.
        const notice = readdirSync(folder).find((f) => /^notice(\.|$)/i.test(f));
        entries.push(
          [
            `${pkg.name} ${pkg.version}`,
            `Licence: ${pkg.license}`,
            ...(pkg.homepage ? [pkg.homepage] : []),
            '',
            text,
            ...(notice
              ? ['', 'NOTICE', '', readFileSync(join(folder, notice), 'utf8').trim()]
              : []),
          ].join('\n'),
        );
      }
      if (entries.length === 0)
        this.error('Found no packages in the bundle: the list would be empty');
      const rule = `\n\n${'-'.repeat(72)}\n\n`;
      this.emitFile({
        type: 'asset',
        fileName: 'licences/third-party.txt',
        source:
          `${brand.name} is built with the work of other people. These are the packages whose code\n` +
          `is part of the app, each with the licence it is shared under.\n` +
          `The typefaces have their own files beside this one.${rule}${entries.join(rule)}\n`,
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
    __SOURCE_URL__: JSON.stringify(source),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  plugins: [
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
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest,wasm,bin,woff2,txt}'],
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
