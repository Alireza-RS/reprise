// Which chord sounds at every beat, worked out from the notes.
//
// A chord is a set of notes, whatever octave they lie in: C, E and G make a C
// chord. So all that sounds during a beat is folded into the twelve note names,
// and each chord there could be is asked how well it explains them. What it has
// speaks for it, above all its root in the bass, and what sounds beside it
// speaks against it. A tune always adds notes that are foreign to the chord, so
// no chord ever explains everything.
//
// Two things people know help as well. Most chords of a song are made of the
// notes of its key. And chords seldom change in the middle of a bar, so a
// change that explains only a little more is not worth its price.
//
// How much each of these counts was fitted to made-up recordings of 60 old
// songs whose chords are printed. In songs it was not fitted to, the root was
// right in 85 of 100 beats, and major or minor as well in 77 to 80.

import type { KeyGuess } from '../listen/keyfind';
import { beatAt } from './beats';
import type { Count } from './bars';
import type { HeardNote } from './notes';

/** What stands behind the root in the name of a chord. */
export type Kind = '' | 'm' | '7' | 'm7' | 'maj7' | 'dim';

/** A chord with four voices, or three, as half steps above its root: root, third, fifth, seventh. How usual it is. */
const KINDS: readonly { kind: Kind; tones: readonly number[]; usual: number }[] = [
  { kind: '', tones: [0, 4, 7], usual: 0.84 },
  { kind: 'm', tones: [0, 3, 7], usual: -0.22 },
  { kind: '7', tones: [0, 4, 7, 10], usual: 1.27 },
  { kind: 'm7', tones: [0, 3, 7, 10], usual: -0.47 },
  { kind: 'maj7', tones: [0, 4, 7, 11], usual: -1.14 },
  { kind: 'dim', tones: [0, 3, 6], usual: -0.27 },
];

/** What root, third, fifth and seventh say for a chord when they sound, and what any other note says against it. */
const TONES = [1, 0.35, 0.1, 0.12];
const FOREIGN = -1.57;
/** The same for the lowest note. */
const IN_BASS = [0.91, -0.06, 0.08, -0.19];
const FOREIGN_BASS = -0.74;
/** For a chord that has only notes of the key, the one that leads home, and home itself. */
const INSIDE = 1.47;
const LEADS_HOME = 0.54;
const HOME = 1.47;
/** What a change of chord costs at the beginning of a bar, in its middle, and elsewhere. */
const CHANGE = { bar: 0.5, middle: 1, elsewhere: 2 };

const SCALE = {
  major: new Set([0, 2, 4, 5, 7, 9, 11]),
  // With the raised seventh, which its chords borrow.
  minor: new Set([0, 2, 3, 5, 7, 8, 10, 11]),
};

/** The lowest note counts as the bass only below this one, the B beneath middle C. */
const BASS = 59;
const SURE = 0.2;
const SURE_BASS = 0.4;

/** All that sounds during one beat, by the twelve names, and the name of its bass. */
interface Sounding {
  names: number[];
  bass: number | null;
}

export interface HeardChord {
  /** The beat at which it begins to sound. */
  beat: number;
  /** The root, 0 for C to 11 for B. */
  root: number;
  kind: Kind;
}

/** What sounds in each beat, one entry for every gap between two beats. */
function soundingIn(notes: readonly HeardNote[], beats: readonly number[]): Sounding[] {
  const lowest = beats.map(() => Infinity);
  const names = beats.map(() => new Array<number>(12).fill(0));
  for (const note of notes) {
    if (note.sure < SURE) continue;
    const first = Math.max(0, Math.floor(beatAt(beats, note.from)));
    for (let i = first; i + 1 < beats.length && beats[i]! < note.to; i += 1) {
      const from = beats[i]!;
      const to = beats[i + 1]!;
      const shared = Math.min(note.to, to) - Math.max(note.from, from);
      if (shared <= 0.03) continue;
      const name = note.midi % 12;
      names[i]![name] = names[i]![name]! + note.sure * Math.sqrt(shared / (to - from));
      if (note.sure > SURE_BASS) lowest[i] = Math.min(lowest[i]!, note.midi);
    }
  }
  return names.slice(0, -1).map((some, i) => {
    const all =
      Math.max(
        0.5,
        some.reduce((a, b) => a + b, 0),
      ) / 4;
    return { names: some.map((n) => n / all), bass: lowest[i]! <= BASS ? lowest[i]! % 12 : null };
  });
}

/** How well a chord explains what sounds. */
function fits({ names, bass }: Sounding, root: number, tones: readonly number[]): number {
  const voice = (name: number) => tones.indexOf((name - root + 12) % 12);
  let sum = 0;
  for (let name = 0; name < 12; name += 1) sum += names[name]! * (TONES[voice(name)] ?? FOREIGN);
  return bass === null ? sum : sum + (IN_BASS[voice(bass)] ?? FOREIGN_BASS);
}

/** How well a chord goes with a key, before anything has been heard. */
function belongs(root: number, { kind, tones }: (typeof KINDS)[number], key: KeyGuess): number {
  const at = (root - key.pc + 12) % 12;
  const inside = tones.every((tone) => SCALE[key.mode].has((at + tone) % 12));
  const isHome = at === 0 && kind === (key.mode === 'major' ? '' : 'm');
  return (inside ? INSIDE : 0) + (at === 7 && kind === '7' ? LEADS_HOME : 0) + (isHome ? HOME : 0);
}

/** The chords of a recording, each where it begins. */
export function chordsIn(
  notes: readonly HeardNote[],
  beats: readonly number[],
  count: Count,
  key: KeyGuess,
): HeardChord[] {
  const chords = Array.from({ length: 12 }, (_, root) =>
    KINDS.map((one) => ({ root, ...one, start: one.usual + belongs(root, one, key) })),
  ).flat();
  let best = chords.map(() => 0);
  const came: number[][] = [];
  let hasBegun = false;
  const beatByBeat = soundingIn(notes, beats);
  beatByBeat.forEach((sounding, i) => {
    const place = (((i - count.first) % count.beats) + count.beats) % count.beats;
    const isMiddle = count.beats === 4 && place === 2;
    const price = place === 0 ? CHANGE.bar : isMiddle ? CHANGE.middle : CHANGE.elsewhere;
    const top = best.indexOf(Math.max(...best));
    const from = best.map((sum, c) => (sum >= best[top]! - price ? c : top));
    // (A few notes before the first chord is struck say nothing about it. And in a pause the last one goes on.)
    const many = sounding.names.filter((much) => much > 0).length;
    hasBegun ||= many > 1;
    const values = chords.map(({ root, tones, start }) =>
      hasBegun && many > 0 ? fits(sounding, root, tones) + start : 0,
    );
    best = from.map((c, to) => best[c]! - (c === to ? 0 : price) + values[to]!);
    came.push(from);
  });
  const out: HeardChord[] = [];
  let now = best.indexOf(Math.max(...best));
  let end = came.length;
  for (let beat = came.length - 1; beat >= 0; beat -= 1) {
    const before = came[beat]![now]!;
    if (beat === 0 || before !== now) {
      const { root, kind } = chords[now]!;
      const chord = { beat, root, kind: asHeard(root, kind, beatByBeat.slice(beat, end)) };
      const next = out[0];
      if (next && next.root === root && next.kind === chord.kind) out[0] = chord;
      else out.unshift(chord);
      end = beat;
    }
    now = before;
  }
  return out;
}

/** Where a seventh is usual, a chord is taken for one that has it. But none is written that never sounds. */
function asHeard(root: number, kind: Kind, beats: readonly Sounding[]): Kind {
  const { tones } = KINDS.find((one) => one.kind === kind)!;
  const seventh = tones[3];
  if (seventh === undefined || beats.some(({ names }) => names[(root + seventh) % 12]! > 0))
    return kind;
  return kind === 'm7' ? 'm' : '';
}

/** Whether several notes sound at once often enough for there to be chords. A tune by itself has none. */
export function hasChords(notes: readonly HeardNote[]): boolean {
  const there = notes.filter((n) => n.sure > SURE_BASS).sort((a, b) => a.from - b.from);
  const isBeside = (n: HeardNote, step: 1 | -1, from: number) => {
    for (let k = from + step; there[k] && Math.abs(there[k]!.from - n.from) < 0.05; k += step)
      if (there[k]!.midi !== n.midi) return true;
    return false;
  };
  const company = there.filter((n, i) => isBeside(n, 1, i) || isBeside(n, -1, i));
  return company.length > there.length * 0.2;
}
