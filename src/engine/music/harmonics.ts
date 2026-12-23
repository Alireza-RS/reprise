// The family of vibrations inside a tone, and what two families have in common.
//
// Anything that repeats evenly is built from vibrations at 1, 2, 3, 4 ... times
// its basic rate. Two notes blend when many members of the two families fall
// on the same frequency, and rub when members nearly meet: then the ear hears
// the two drift in and out of step.

/** Two members count as the same when they are closer than this, as a ratio: 3 cents. */
const SAME = 2 ** (3 / 1200) - 1;
/** Two members rub when they are apart, but closer than this: a little over a semitone. */
const CLOSE = 2 ** (1.1 / 12) - 1;

export interface Meeting {
  /** Where it is: the frequency of the member of the first note, as a multiple of `unit`. */
  at: number;
  /** Which notes meet there, by their place in the list. */
  notes: number[];
}

/** The members of each note up to a limit. Notes are given by their frequencies in any one unit. */
export function families(notes: readonly number[], limit: number): number[][] {
  return notes.map((hz) =>
    Array.from({ length: Math.floor(limit / hz + 1e-9) }, (_, i) => hz * (i + 1)),
  );
}

/** Every place where members of two or more notes fall together. */
export function meetings(rows: readonly (readonly number[])[]): Meeting[] {
  const out: Meeting[] = [];
  rows.forEach((row, note) => {
    for (const at of row) {
      const there = out.find((m) => Math.abs(m.at / at - 1) < SAME);
      if (there) {
        if (!there.notes.includes(note)) there.notes.push(note);
      } else out.push({ at, notes: [note] });
    }
  });
  return out.filter((m) => m.notes.length > 1).sort((a, b) => a.at - b.at);
}

/** Every pair of members, one from each of two notes, that nearly meet and so rub. */
export function rubs(a: readonly number[], b: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const x of a) {
    for (const y of b) {
      const gap = Math.max(x, y) / Math.min(x, y) - 1;
      if (gap >= SAME && gap < CLOSE) out.push([x, y]);
    }
  }
  return out;
}
