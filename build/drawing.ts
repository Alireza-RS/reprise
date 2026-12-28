// Of abcjs only what reads and draws music goes into the app. The library also
// plays, edits, makes MIDI files and writes tablature. The app does all of that
// in its own way or not at all, and that half weighed 120 kB in the plugin's code.

import type { Plugin } from 'vite';

const ENTRY = '\0reprise-abcjs';
const NOTHING = '\0reprise-abcjs-nothing';
const LINE = '\0reprise-abcjs-line';
/** What the drawing asks for by name and calls only for music that is to be played, or tablature. */
const LEFT_OUT = /\/(synth\/abc_midi_(sequencer|flattener)|tablatures\/abc_tablatures)$/;

/** The three functions that the app uses (src/ui/drawing.ts, src/engine/score/). */
const THREE = `module.exports = {
  parseOnly: require('abcjs/src/api/abc_tunebook').parseOnly,
  renderAbc: require('abcjs/src/api/abc_tunebook_svg'),
  tuneMetrics: require('abcjs/src/api/tune-metrics'),
};`;

/**
 * Where the library sets the notes of a line. It has a way of its own to space them by their time,
 * without a care for bars, and hands it what was asked for. Here that is a function of the app's
 * (src/ui/grid.ts), and it gets the library's own way of putting all as close together as can be.
 */
const LINES = /\/layout-in-grid$/;
const LAY = `const edgeOf = require('abcjs/src/write/layout/get-left-edge-of-staff');
const pack = require('abcjs/src/write/layout/staff-group');
module.exports = (renderer, line, { lay }) => {
  const { getTextSize, voices, brace, bracket } = line;
  const edge = edgeOf(renderer, getTextSize, voices, brace, bracket);
  lay(line, () => pack(0, renderer.minPadding, false, line, edge));
  return line.w - edge;
};`;

export function drawingOnly(): Plugin {
  return {
    name: 'reprise-drawing-only',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer = '') {
      if (source === 'abcjs') return ENTRY;
      const isTheirs = importer.replaceAll('\\', '/').includes('/node_modules/abcjs/');
      if (!isTheirs) return null;
      return LEFT_OUT.test(source) ? NOTHING : LINES.test(source) ? LINE : null;
    },
    load(id) {
      if (id === ENTRY) return THREE;
      if (id === LINE) return LAY;
      return id === NOTHING ? 'module.exports = {};' : null;
    },
  };
}
