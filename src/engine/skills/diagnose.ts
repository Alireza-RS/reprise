// Telling a slip from a gap, and finding where a gap sits.
//
// One miss on a skill that has been right many times is most likely a slip,
// and nothing changes. Two misses in a row drop the belief far enough that a
// gap is the better explanation, and then the app looks underneath: it tries
// the skills this one rests on, weakest first, and re-teaches the first that
// fails. What was actually answered is used to choose where to look first.

import { LETTERS, midiToSpelled, noteName, parseNoteName, spelledToMidi } from '../music/notes';
import { GAP_THRESHOLD } from './bkt';
import type { Catalog } from './catalog';
import type { Learner } from './learner';
import type { SkillDef } from './types';

export interface MissReading {
  /** One sentence about what the answer suggests, or null when it says nothing special. */
  text: string | null;
  /** A skill worth checking first because of what was answered. */
  probeFirst: string | null;
}

/** Reads a wrong answer for what it reveals. `expected` and `got` are note names such as "E4". */
export function readMiss(def: SkillDef, expected: unknown, got: unknown): MissReading {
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
  if (!want || !had) return { text: null, probeFirst: null };

  if (def.drill === 'name-note') {
    const diff = (LETTERS.indexOf(had.letter) - LETTERS.indexOf(want.letter) + 7) % 7;
    if (diff === 1 || diff === 6) {
      return {
        text: `You answered ${had.letter}, the very next letter to ${want.letter}. That is one line-or-space out: count the position again from a line you are sure of.`,
        probeFirst: 'theory.staff',
      };
    }
    const clef = def.params.clef;
    if ((clef === 'treble' && diff === 2) || (clef === 'bass' && diff === 5)) {
      return {
        text: `You answered ${had.letter}. That is what this position would be in the ${clef === 'treble' ? 'bass' : 'treble'} clef, so check which clef the line starts with.`,
        probeFirst: 'theory.staff',
      };
    }
    if (diff === 2 || diff === 5) {
      return {
        text: `You answered ${had.letter}, two letters from ${want.letter}: the next line instead of this line, or the next space instead of this space.`,
        probeFirst: 'theory.staff',
      };
    }
    return { text: null, probeFirst: null };
  }

  const wantMidi = spelledToMidi(want);
  const hadMidi = spelledToMidi(had);
  const gap = hadMidi - wantMidi;
  if (gap !== 0 && gap % 12 === 0) {
    return {
      text: `You played ${noteName(hadMidi)}: the right letter, ${Math.abs(gap) / 12 === 1 ? 'an octave' : 'octaves'} too ${gap > 0 ? 'high' : 'low'}. Find middle C first and count from there.`,
      probeFirst: 'theory.keyboard',
    };
  }
  if (Math.abs(gap) <= 2 && gap !== 0) {
    return {
      text: `You played ${noteName(hadMidi)}, the key right next to ${noteName(wantMidi)}. Use the black keys as landmarks: C sits left of the two, F left of the three.`,
      probeFirst: 'theory.keyboard',
    };
  }
  return { text: null, probeFirst: null };
}

export interface Diagnosis {
  /** A slip (known skill, one miss), a gap (two misses in a row), or just a hint about a miss on something still new. */
  kind: 'slip' | 'gap' | 'hint';
  /** One or two sentences for the learner. */
  message: string;
  /** Skills to try, in order. Empty for a slip. */
  probes: string[];
  /** The lesson to open if every probe passes: the gap is in the skill itself. */
  reteach: string;
}

/**
 * Decides what a miss means, given the learner's record including that miss.
 * Call it after the attempt has been stored.
 */
export function diagnose(skillId: string, learner: Learner, catalog: Catalog): Diagnosis | null {
  const def = catalog.get(skillId);
  const state = learner.get(skillId);
  if (!def || !state || state.lastCorrect) return null;
  const reading = readMiss(def, state.lastExpected, state.lastGot);
  const belief = Math.round(state.pKnow * 100);

  if (state.missesInARow < 2 && state.pKnow >= GAP_THRESHOLD) {
    return {
      kind: 'slip',
      message:
        `Most likely a slip. You have had this right ${state.right} time${state.right === 1 ? '' : 's'}, ` +
        `and one miss only moves the app's belief that you know it to ${belief} percent.` +
        (reading.text ? ` ${reading.text}` : ''),
      probes: [],
      reteach: def.why,
    };
  }
  if (state.missesInARow < 2) {
    // A first miss on something still new: no verdict yet, just the hint.
    return reading.text
      ? { kind: 'hint', message: reading.text, probes: [], reteach: def.why }
      : null;
  }

  const candidates = [...def.prereqs];
  const whySkill = `theory.${def.why}`;
  if (catalog.get(whySkill) && whySkill !== skillId && !candidates.includes(whySkill))
    candidates.push(whySkill);
  const ranked = candidates
    .filter((id) => catalog.get(id))
    .sort((a, b) => learner.pKnow(a) - learner.pKnow(b));
  const probes =
    reading.probeFirst && catalog.get(reading.probeFirst)
      ? [reading.probeFirst, ...ranked.filter((id) => id !== reading.probeFirst)]
      : ranked;

  return {
    kind: 'gap',
    message:
      `Two misses in a row, so this is probably not a slip: the belief that you know it has dropped to ${belief} percent. ` +
      (probes.length > 0
        ? 'The app will check what this rests on, weakest first, to find where the gap is.'
        : 'Nothing sits underneath this one, so the app will go over it again from the start.') +
      (reading.text ? ` ${reading.text}` : ''),
    probes: probes.slice(0, 4),
    reteach: def.why,
  };
}
