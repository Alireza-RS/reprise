// How the notes of one player hang together. A bow, a breath and a voice go on
// from note to note: a note lasts until the next one comes, and what lies
// between two of them is a change of the bow or a stroke of the tongue, and no
// hole. There is one only where the page asks for it: at a rest, and at a dot,
// where the bow is lifted and the string rings on by itself. Where a curved
// line leads from one note to the next there is not even a new stroke, and a
// voice needs no such line: it sings on until it has to breathe.

import type { Instrument } from './players';

/** How somebody holds a note: a group with its bows, one player with theirs, with a breath, or with a voice. Whatever is struck, plucked or has pipes has no part in this. */
export type Holds = 'bows' | 'bow' | 'breath' | 'voice';

const HOLDS: Partial<Record<Instrument, Holds>> = {
  violin: 'bow',
  violins: 'bows',
  viola: 'bows',
  cello: 'bows',
  bass: 'bows',
  flute: 'breath',
  recorder: 'breath',
  oboe: 'breath',
  clarinet: 'breath',
  bassoon: 'breath',
  trumpet: 'breath',
  horn: 'breath',
  trombone: 'breath',
  tuba: 'breath',
  choir: 'voice',
  soprano: 'voice',
  alto: 'voice',
  tenor: 'voice',
  baritone: 'voice',
  basso: 'voice',
};
export const holdsOf = (name: Instrument | null | undefined): Holds | undefined =>
  name ? HOLDS[name] : undefined;

/** One note, as it is played, in seconds. */
interface Played {
  at: number;
  dur: number;
  midi: number;
  /** Whose it is: two that share a staff have a voice each. */
  voice: number;
  /** A curved line leads on to the next note. */
  on?: boolean;
  /** Its player goes on by themselves, without a line. */
  isSung?: boolean;
}

/** How a note comes out of the one before it, and into the next. */
export interface Flow {
  /** How long it lasts: until the next one begins, where that follows at once. */
  lasts: number;
  /** For how many seconds nobody plays after it in its voice. */
  rest: number;
  /** The one before it lasts until it begins. */
  follows?: boolean;
  /** It comes out of the one before it without a new stroke, and the next one out of it. */
  isJoined?: boolean;
  goesOver?: boolean;
  /** The next one is another stroke on the same key. */
  repeats?: boolean;
}

/** Notes that begin within so many seconds of each other begin together. */
const MOMENT = 0.03;
/** A gap shorter than this between two notes is none that anybody wrote. */
const HAIR = 0.04;

/** How every note hangs together with its neighbours. */
export function flowOf(notes: readonly Played[]): Flow[] {
  const out: Flow[] = notes.map(({ dur }) => ({ lasts: dur, rest: Infinity }));
  /** The notes of each voice that begin together. */
  const voices = new Map<number, number[][]>();
  const inOrder = notes.map((_, i) => i).sort((a, b) => notes[a]!.at - notes[b]!.at);
  for (const i of inOrder) {
    const { at, voice } = notes[i]!;
    const own = voices.get(voice) ?? [];
    voices.set(voice, own);
    const last = own.at(-1);
    if (last && at - notes[last[0]!]!.at < MOMENT) last.push(i);
    else own.push([i]);
  }
  for (const own of voices.values())
    own.forEach((group, g) => {
      const next = own[g + 1];
      if (!next) return;
      const begins = notes[next[0]!]!.at;
      for (const i of group) {
        const { at, dur, midi, on, isSung } = notes[i]!;
        const rest = begins - at - dur;
        out[i]!.rest = Math.max(0, rest);
        // (What is held on under the next note is somebody's of its own.)
        if (Math.abs(rest) > HAIR) continue;
        out[i]!.lasts = begins - at;
        out[i]!.rest = 0;
        for (const other of next) out[other]!.follows = true;
        const isAgain = next.some((other) => notes[other]!.midi === midi);
        if (!on && (!isSung || isAgain)) {
          if (isAgain) out[i]!.repeats = true;
          continue;
        }
        // The nearest of those that come is the one it becomes, and one of them comes out of one only.
        const free = next.filter((other) => !out[other]!.isJoined);
        if (free.length === 0) continue;
        const to = free.reduce((a, b) =>
          Math.abs(notes[a]!.midi - midi) <= Math.abs(notes[b]!.midi - midi) ? a : b,
        );
        out[i]!.goesOver = true;
        out[to]!.isJoined = true;
      }
    });
  return out;
}
