// The little notes that are printed small before a big one. The page gives
// them no time of their own. Whoever plays takes it from the note before, so
// that the big one still comes on its beat, and lets them go by about as
// quickly in a slow piece as in a fast one: they adorn a note and are no part
// of the beat.

/** How long each of them lasts, in seconds. */
const EACH = 0.07;
/** All of them together take no more than this part of the time since the note before began. */
const MOST = 0.5;
/** What begins within so many seconds is one chord. */
const CHORD = 0.001;

/** A note that stands on a page, in seconds. In a chord it does not matter which of the notes has the little ones. */
interface Written {
  voice: number;
  at: number;
  dur: number;
  little?: readonly number[] | undefined;
  midi?: number;
  /** One of the little notes is this very note, and is held into it. */
  isLittleHeld?: boolean | undefined;
}

export interface LittleNote {
  /** The note that it adorns, by its place among the others. */
  of: number;
  at: number;
  dur: number;
  midi: number;
}

/**
 * When the little notes sound. `moved` has the notes that give way to them, by
 * their places: the one before lets go sooner. Where there is none before it,
 * at the very beginning, the little notes come on the beat and theirs behind them.
 */
export function littleNotes(notes: readonly Written[]): {
  little: LittleNote[];
  moved: Map<number, { at: number; dur: number }>;
} {
  const little: LittleNote[] = [];
  const moved = new Map<number, { at: number; dur: number }>();
  const voices = new Map<number, number[]>();
  notes.forEach(({ voice }, i) => {
    const own = voices.get(voice);
    if (own) own.push(i);
    else voices.set(voice, [i]);
  });
  for (const own of voices.values()) {
    if (!own.some((i) => notes[i]!.little?.length)) continue;
    own.sort((a, b) => notes[a]!.at - notes[b]!.at);
    let before: number[] = [];
    for (let i = 0; i < own.length;) {
      const { at } = notes[own[i]!]!;
      const chord = [own[i]!];
      while (++i < own.length && notes[own[i]!]!.at - at < CHORD) chord.push(own[i]!);
      const of = chord.find((one) => notes[one]!.little?.length);
      if (of !== undefined) {
        const its = notes[of]!.little!;
        const room = at - (before.length > 0 ? notes[before[0]!]!.at : 0);
        const isFirst = room < CHORD;
        const each = Math.min(EACH, ((isFirst ? notes[of]!.dur : room) * MOST) / its.length);
        const from = isFirst ? at : at - each * its.length;
        const held = new Set<number>();
        its.forEach((midi, n) => {
          const at = from + n * each;
          const same = chord.find((one) => {
            const { midi: its, isLittleHeld } = notes[one]!;
            return isLittleHeld && its === midi && !held.has(one);
          });
          if (same === undefined) return little.push({ of, at, dur: each, midi });
          // It is struck where its little one stands, and not again.
          held.add(same);
          const { at: written, dur } = notes[same]!;
          return moved.set(same, { at, dur: written + dur - at });
        });
        for (const one of isFirst ? chord : before) {
          if (held.has(one)) continue;
          const note = moved.get(one) ?? notes[one]!;
          const end = note.at + note.dur;
          if (isFirst)
            moved.set(one, { at: at + each * its.length, dur: note.dur - each * its.length });
          else if (end > from) moved.set(one, { at: note.at, dur: from - note.at });
        }
      }
      before = chord;
    }
  }
  return { little, moved };
}

/** Whoever practises is slower: they are looked for from so long before their note to so long behind it, in milliseconds. */
const BEFORE = 700;
const BEHIND = 200;

/** Whether a key is one of the little notes, struck about where they stand. Nobody has to play them, and nobody is wrong who does. */
export const isLittleBefore = (
  { midi, ms }: { midi?: number | undefined; ms: number },
  notes: readonly { ms: number; little?: readonly number[] | undefined }[],
): boolean =>
  midi !== undefined &&
  notes.some(
    ({ ms: at, little }) => little?.includes(midi) && ms > at - BEFORE && ms < at + BEHIND,
  );
