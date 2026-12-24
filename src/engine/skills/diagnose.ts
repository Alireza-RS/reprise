// Telling a slip from a gap.
//
// One miss on a skill that has been right many times is most likely a slip,
// and nothing changes. Two misses in a row drop the belief far enough that a
// gap is the better explanation, and then the app looks underneath (search.ts).

import { LETTERS, midiToSpelled, noteName, parseNoteName, spelledToMidi } from '../music/notes';
import { GAP_THRESHOLD } from './bkt';
import type { Catalog } from './catalog';
import type { Learner } from './learner';
import type { SkillDef } from './types';

/** One sentence about what a wrong answer suggests, or null when it says nothing special. `expected` and `got` are note names such as "E4". */
export function readMiss(def: SkillDef, expected: unknown, got: unknown): string | null {
  const want =
    typeof expected === 'string'
      ? parseNoteName(expected)
      : typeof expected === 'number'
        ? midiToSpelled(expected)
        : null;
  const had =
    typeof got === 'string'
      ? parseNoteName(got)
      : typeof got === 'number'
        ? midiToSpelled(got)
        : null;
  if (!want || !had) return null;

  if (def.drill === 'name-note') {
    const diff = (LETTERS.indexOf(had.letter) - LETTERS.indexOf(want.letter) + 7) % 7;
    if (diff === 1 || diff === 6) {
      return `You answered ${had.letter}, the very next letter to ${want.letter}. That is one line-or-space out: count the position again from a line you are sure of.`;
    }
    const clef = def.params.clef;
    if ((clef === 'treble' && diff === 2) || (clef === 'bass' && diff === 5)) {
      return `You answered ${had.letter}. That is what this position would be in the ${clef === 'treble' ? 'bass' : 'treble'} clef, so check which clef the line starts with.`;
    }
    if (diff === 2 || diff === 5) {
      return `You answered ${had.letter}, two letters from ${want.letter}: the next line instead of this line, or the next space instead of this space.`;
    }
    return null;
  }

  const wantMidi = spelledToMidi(want);
  const hadMidi = spelledToMidi(had);
  const gap = hadMidi - wantMidi;
  if (gap !== 0 && gap % 12 === 0) {
    return `You played ${noteName(hadMidi)}: the right letter, ${Math.abs(gap) / 12 === 1 ? 'an octave' : 'octaves'} too ${gap > 0 ? 'high' : 'low'}. Find middle C first and count from there.`;
  }
  if (Math.abs(gap) <= 2 && gap !== 0) {
    return `You played ${noteName(hadMidi)}, the key right next to ${noteName(wantMidi)}. Use the black keys as landmarks: C sits left of the two, F left of the three.`;
  }
  return null;
}

export interface Diagnosis {
  /** A slip (known skill, one miss), a gap (two misses in a row), or just a hint about a miss on something still new. */
  kind: 'slip' | 'gap' | 'hint';
  /** One or two sentences for the learner. */
  message: string;
  /** What the answer itself suggests, if anything. */
  hint: string | null;
}

/**
 * Decides what a miss means, given the learner's record including that miss.
 * Call it after the attempt has been stored.
 */
export function diagnose(skillId: string, learner: Learner, catalog: Catalog): Diagnosis | null {
  const def = catalog.get(skillId);
  const state = learner.get(skillId);
  if (!def || !state || state.lastCorrect) return null;
  const hint = readMiss(def, state.lastExpected, state.lastGot);
  const belief = Math.round(state.pKnow * 100);

  if (state.missesInARow >= 2) {
    const message =
      `Two misses in a row, so this is probably not a slip: the belief that you know it has dropped to ${belief} percent. ` +
      'A few quick questions about what it rests on will show where the gap is.' +
      (hint ? ` ${hint}` : '');
    return { kind: 'gap', message, hint };
  }
  if (state.pKnow >= GAP_THRESHOLD) {
    const message =
      `Most likely a slip. You have had this right ${state.right} time${state.right === 1 ? '' : 's'}, ` +
      `and one miss only moves the app's belief that you know it to ${belief} percent.` +
      (hint ? ` ${hint}` : '');
    return { kind: 'slip', message, hint };
  }
  // A first miss on something still new: no verdict yet, just the hint.
  return hint ? { kind: 'hint', message: hint, hint } : null;
}
