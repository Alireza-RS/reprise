// Of abcjs only what reads and draws music goes into the app. The library also
// plays, edits, makes MIDI files and writes tablature. The app does all of that
// in its own way or not at all, and that half weighed 120 kB in the plugin's code.

import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const ENTRY = '\0reprise-abcjs';
const NOTHING = '\0reprise-abcjs-nothing';
const LINE = '\0reprise-abcjs-line';
const PAGE = '\0reprise-abcjs-page';
const HEIGHTS = '\0reprise-abcjs-heights';
const HEADS = '\0reprise-abcjs-heads';
const TIMES = '\0reprise-abcjs-times';
const WRITER = '\0reprise-abcjs-writer';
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

/**
 * And where the signs at the notes stand (src/ui/signs.ts). On which side of the staff is said before
 * the library lays out a page. How far away from it is found out once the notes of a line and their
 * beams have their places, just before the library asks how high the line is.
 */
const SIGNS = JSON.stringify(
  fileURLToPath(new URL('../src/ui/signs.ts', import.meta.url)).replaceAll('\\', '/'),
);
const SIDES = `const lay = require('abcjs/src/write/layout/layout');
const { sideSigns } = require(${SIGNS});
module.exports = (renderer, tune, ...more) => {
  for (const { staffGroup } of tune.lines) if (staffGroup) sideSigns(staffGroup);
  return lay(renderer, tune, ...more);
};`;
const STAND = `const measure = require('abcjs/src/write/layout/set-upper-and-lower-elements');
const { lowerVerses, standSigns } = require(${SIGNS});
module.exports = (renderer, line) => {
  standSigns(line);
  measure(renderer, line);
  lowerVerses(line);
};`;
/**
 * The library has no sign for a rest of more than two whole notes, and none for a note of more than
 * four: it wrote "pitch is undefined" on the page. A rest gets the sign that stands for a whole bar.
 */
const HEAD = `const draw = require('abcjs/src/write/creation/create-note-head');
module.exports = (item, sign, note, how) => {
  if (sign !== undefined) return draw(item, sign, note, how);
  return draw(item, note.name ? 'noteheads.dbl' : 'rests.whole', note, { ...how, dot: 0 });
};`;

/**
 * It also moved the rests of one voice off the notes of another, but only after the staff had been
 * measured. That is done in src/ui/signs.ts as well: here it hears of no two voices at the same time.
 */
const NEVER = `module.exports = (lines) => lines.map(() => []);`;

/**
 * The curves into a chord whose notes were struck before it, as little notes or one after the other
 * (HOLDS_ON in src/engine/score/asks.ts). The library knows curves from one note to the next only. So the
 * last head at each height is kept for each voice, and when it was, and the chord gets a curve from every
 * one that it holds on to.
 */
const HOLDS = `const Writer = require('abcjs/src/write/creation/abstract-engraver');
const Curve = require('abcjs/src/write/creation/elements/tie-element');
const { addSlursAndTies, createNote } = Writer.prototype;
Writer.prototype.createNote = function (note, nostem, isAlone, voice) {
  voice.at = voice.next ?? 0;
  voice.next = voice.at + (note.duration ?? 0);
  return createNote.call(this, note, nostem, isAlone, voice);
};
Writer.prototype.addSlursAndTies = function (item, note, head, voice, dir, isGrace) {
  addSlursAndTies.call(this, item, note, head, voice, dir, isGrace);
  const heads = (voice.reprise ??= new Map());
  const { decoration, gracenotes = [], pitches } = item.abcelem;
  const from = !isGrace && decoration?.includes('xstem') && heads.get(head.pitch);
  const byLittle = gracenotes.some((g) => pitches?.some((p) => p.verticalPos === g.verticalPos));
  if (from && (byLittle ? from.isGrace && from.at === voice.at : voice.at - from.at < 2.01)) {
    const { head: anchor1, isGrace } = from;
    const curve = new Curve({ anchor1, stemDir: this.stemdir, isGrace, voiceNumber: voice.voicenumber });
    curve.setEndAnchor(head);
    voice.setRange(curve);
    voice.addOther(curve);
  }
  heads.set(head.pitch, { head, isGrace, at: voice.at });
};
module.exports = Writer;`;

/** What stands in the place of which file of the library. */
const INSTEAD: readonly [RegExp, string][] = [
  [LEFT_OUT, NOTHING],
  [LINES, LINE],
  [/\/layout\/layout$/, PAGE],
  [/\/set-upper-and-lower-elements$/, HEIGHTS],
  [/\/create-note-head$/, HEADS],
  [/\/to-time-and-staff-based$/, TIMES],
  [/\/abstract-engraver$/, WRITER],
];
const OWN: Readonly<Record<string, string>> = {
  [ENTRY]: THREE,
  [NOTHING]: 'module.exports = {};',
  [LINE]: LAY,
  [PAGE]: SIDES,
  [HEIGHTS]: STAND,
  [HEADS]: HEAD,
  [TIMES]: NEVER,
  [WRITER]: HOLDS,
};

export function drawingOnly(): Plugin {
  return {
    name: 'reprise-drawing-only',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer = '') {
      if (source === 'abcjs') return ENTRY;
      const isTheirs = importer.replaceAll('\\', '/').includes('/node_modules/abcjs/');
      return (isTheirs && INSTEAD.find(([their]) => their.test(source))?.[1]) || null;
    },
    load: (id) => OWN[id] ?? null,
  };
}
