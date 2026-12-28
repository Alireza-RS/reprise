// Builds the Obsidian plugin: the three files Obsidian reads from a plugin's
// folder, and beside them the piano's recordings, which the plugin reads.
//
//   npm run build:obsidian   writes them to dist-obsidian/
//   npm run build:vault      writes them into the plugin folder of your own vault
//
// Where that folder is differs from one computer to the next, so it is not
// written in this repository. It is read from the environment variable
// REPRISE_PLUGIN_DIR or, failing that, from the first line of the file
// .vault-plugin-dir beside this one, which git ignores. Its path ends in
// .obsidian/plugins/reprise.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { overBudget } from './build/budget.ts';
import { drawingOnly } from './build/drawing.ts';
import { facts, version } from './build/facts.ts';
import { packedLessons } from './build/lessons.ts';
import { packageFolders, thirdPartyText } from './build/notices.ts';
import { packedText } from './build/packed.ts';
import { instrumentsOfThePlugin } from './build/instruments.ts';
import { builtFrom, PIANO_FILE, PIANO_NAME, pianoFacts } from './build/piano.ts';
import { pluginDirFrom, refusal } from './build/vaultdir.ts';
import manifest from './manifest.json' with { type: 'json' };

/** Stands in the app's code where the licence list belongs, until the finished bundle says what is in it. */
const LIST_GOES_HERE = '%%THIRD-PARTY-LICENCES%%';

/** Writes manifest.json, styles.css and the piano beside main.js, and the licence list into it. */
function pluginFiles(isVault: boolean): Plugin {
  return {
    name: 'reprise-obsidian-files',
    generateBundle(_options, bundle) {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: `${JSON.stringify({ ...manifest, version }, null, 2)}\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'styles.css',
        source: readFileSync('src/obsidian/styles.css', 'utf8'),
      });
      // (A sync program carries what is written. The piano is written where it has changed, and not with every build.)
      const piano = readFileSync(PIANO_FILE);
      const there = isVault ? join(vaultFolder(), PIANO_NAME) : '';
      if (!existsSync(there) || !readFileSync(there).equals(piano))
        this.emitFile({ type: 'asset', fileName: PIANO_NAME, source: piano });
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      // Obsidian reads one file of code. A second one would never arrive in the learner's vault.
      if (chunks.length !== 1) this.error(`The plugin came out as ${chunks.length} files of code`);
      const main = chunks[0]!;
      const parts = main.code.split(LIST_GOES_HERE);
      if (parts.length !== 2) this.error('The place for the licence list was not found');
      const list = JSON.stringify(thirdPartyText(packageFolders(main.moduleIds)));
      main.code = parts.join(list.slice(1, -1).replaceAll('`', '\\`').replaceAll('${', '\\${'));
      const tooBig = overBudget(Buffer.byteLength(main.code));
      if (tooBig) this.error(tooBig);
    },
  };
}

/** The folder in a vault to build into, or an end to the build that says what is missing. */
function vaultFolder(): string {
  const file = join(process.cwd(), '.vault-plugin-dir');
  const dir = pluginDirFrom(
    process.env.REPRISE_PLUGIN_DIR,
    existsSync(file) ? readFileSync(file, 'utf8') : null,
  );
  const there = dir ? join(dir, 'manifest.json') : '';
  const problem = refusal(
    dir,
    manifest.id,
    there && existsSync(there) ? readFileSync(there, 'utf8') : null,
  );
  if (problem || !dir) throw new Error(problem ?? 'No folder');
  return resolve(dir);
}

export default defineConfig(({ mode }) => ({
  define: {
    ...facts('obsidian', version),
    // (By hand it is built from a copy with its history, which knows where it stands.)
    __BUILD_COMMIT__: JSON.stringify(builtFrom()),
    __PIANO__: JSON.stringify(pianoFacts()),
    __INSTRUMENTS__: JSON.stringify(instrumentsOfThePlugin()),
  },
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: mode === 'vault' ? vaultFolder() : 'dist-obsidian',
    // The plugin's folder also holds its settings (data.json): only our own four files are replaced.
    emptyOutDir: mode !== 'vault',
    sourcemap: false,
    // Everything else travels in main.js, the typefaces too.
    assetsInlineLimit: () => true,
    chunkSizeWarningLimit: 4000,
    lib: { entry: 'src/obsidian/main.ts', formats: ['cjs'], fileName: () => 'main.js' },
    rolldownOptions: {
      external: ['obsidian', 'electron'],
      output: { exports: 'named', codeSplitting: false },
    },
  },
  plugins: [drawingOnly(), packedText(), packedLessons(), pluginFiles(mode === 'vault')],
}));
