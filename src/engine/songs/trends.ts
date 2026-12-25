// Hooktheory's own numbers for chords, and ours. It counts every chord from
// the major key: 1 to 7 are the chords of the key itself, a letter in front
// means that the chord is borrowed from another scale on the same home note
// ("b7" from minor), and "5/6" is the chord that leans on the sixth one as the
// fifth leans on home. Figures behind the number tell a seventh or another
// note at the bottom.

import type { Degree } from '../music/degrees';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** The notes of the major scale, begun at another step of it, as semitones above that one. */
const majorFrom = (step: number) =>
  MAJOR.map((_, i) => (MAJOR[(step - 1 + i) % 7]! - MAJOR[step - 1]! + 12) % 12);

/** The scales that a letter in front of the number stands for: Dorian is the major scale begun at its second note, and so on. */
const SCALES: Readonly<Record<string, readonly number[]>> = {
  '': MAJOR,
  D: majorFrom(2),
  Y: majorFrom(3),
  L: majorFrom(4),
  M: majorFrom(5),
  b: majorFrom(6),
  C: majorFrom(7),
};
/** How far a chord that leans on another one lies above it. The seventh is a diminished one. */
const LEANS: Readonly<Record<string, number>> = { 4: 5, 5: 7, 7: 11 };

const FIGURES = '(?:64|65|6|7|43|42)?';
const PLAIN = new RegExp(`^([bDYLMC]?)([1-7])${FIGURES}$`);
const APPLIED = new RegExp(`^([457])${FIGURES}/([1-7])$`);

/** The chord of three notes that a scale has on one of its steps. */
function triadOn(scale: readonly number[], step: number): Degree {
  const at = scale[step - 1]!;
  const above = (steps: number) => (scale[(step - 1 + steps) % 7]! - at + 12) % 12;
  return { at, kind: above(2) === 4 ? 'major' : above(4) === 6 ? 'dim' : 'minor' };
}

/** What a number of theirs stands for. Null for what this app has no name for. */
export function degreeOfId(id: string): Degree | null {
  const plain = PLAIN.exec(id);
  if (plain) return triadOn(SCALES[plain[1]!]!, Number(plain[2]));
  const applied = APPLIED.exec(id);
  if (!applied) return null;
  const target = triadOn(SCALES['']!, Number(applied[2]));
  const by = applied[1]!;
  return { at: (target.at + LEANS[by]!) % 12, kind: by === '7' ? 'dim' : 'major' };
}

/** The numbers there are for chords of three notes, the plainest first. */
const IDS: readonly string[] = [
  ...Array.from({ length: 7 }, (_, i) => `${i + 1}`),
  ...['5/2', '5/3', '5/5', '5/6'],
  ...Array.from({ length: 7 }, (_, i) => `b${i + 1}`),
  ...['7/2', '7/3', '7/5', '7/6', 'M3', 'D6', 'Y2', 'L4'],
];

/** The number of theirs for a chord in a major key, or null when there is none. */
export function idOf({ at, kind }: Degree): string | null {
  return (
    IDS.find((id) => {
      const degree = degreeOfId(id)!;
      return degree.at === at && degree.kind === kind;
    }) ?? null
  );
}

export interface TheirSong {
  title: string;
  artist: string;
  /** "Chorus". */
  section: string;
  /** Its page there, when it is one of theirs. */
  url: string | null;
}

const asList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((one) => one && typeof one === 'object') : [];
const asText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Reads the list of songs in an answer of theirs. */
export function readSongs(answer: unknown): TheirSong[] {
  return asList(answer)
    .map(({ song, artist, section, url }) => ({
      title: asText(song),
      artist: asText(artist),
      section: asText(section),
      url: /^https?:\/\/(www\.)?hooktheory\.com\//.test(asText(url)) ? asText(url) : null,
    }))
    .filter((one) => one.title);
}

/**
 * Reads what comes next, as shares of all. Kinds of the same chord are put together: for them a
 * seventh or another note at the bottom makes a chord another one. What this app has no name for
 * is left out of the list, so the shares may come to less than one.
 */
export function readNext(answer: unknown): { degree: Degree; share: number }[] {
  const all = new Map<string, { degree: Degree; share: number }>();
  for (const { chord_ID, probability } of asList(answer)) {
    const degree = degreeOfId(String(chord_ID));
    if (!degree || typeof probability !== 'number' || !(probability > 0)) continue;
    const name = `${degree.at} ${degree.kind}`;
    const before = all.get(name)?.share ?? 0;
    all.set(name, { degree, share: before + probability });
  }
  return [...all.values()].sort((a, b) => b.share - a.share);
}
