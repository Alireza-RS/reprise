// Drums that stand in a file like anybody else. A file has a channel of its own
// for a drum kit, but whoever types in an old score writes the triangle or the
// bass drum on a staff, as it is printed: all its notes on one key, and only the
// name of the part or the number of its sound says that it is beaten. Played as it
// stands that is a piano hammering on one key.

/** What a drum is called in a score, and which drum of the kit plays it. */
const CALLED: readonly (readonly [RegExp, number])[] = [
  [/triang/i, 81],
  [/castan|castagn|kastagn|nacch/i, 85],
  [/tamb(o|ou)?u?rin|pandeir|pandere|schellen/i, 54],
  [/cymb|piatti|becken|cinell/i, 49],
  [/snare|side ?drum|military|caisse claire|kleine trommel|tamburo|tambour\b/i, 38],
  [/drum|cassa\b|caisse|trommel|tambor|bombo|perc|batter|schlag/i, 36],
];
const drumIn = (words: string): number | null =>
  CALLED.find(([word]) => word.test(words))?.[1] ?? null;

/** Bells that tinkle, wood blocks, and three kinds of drums with a height. */
const TINKLE = 112;
const WOOD = 115;
const LAST_DRUM = 118;
/** The drums of the kit from the lowest to the highest, each up to a key. */
const HIGH: readonly (readonly [below: number, key: number])[] = [
  [48, 41],
  [55, 43],
  [62, 45],
  [69, 47],
  [Infinity, 50],
];

/** From this number on the sounds are drums and noises. */
export const NOISES = WOOD;

/** With fewer strokes than this on one key a part need not be a drum. */
const FEW = 8;

/**
 * Which drum of the kit plays a part, by the note: null where it is no drum. `program` is the
 * number that the part itself sets, and `words` say who plays the piece, where a library knows.
 */
export function drumsOf(
  part: { name: string; program: number | undefined; keys: readonly number[] },
  words = '',
): ((midi: number) => number) | null {
  const { name, program, keys } = part;
  if (program === WOOD) return () => 76;
  if (program !== undefined && program > WOOD && program <= LAST_DRUM)
    return (midi) => HIGH.find(([below]) => midi < below)![1];
  if (keys.length === 0 || keys.some((key) => key !== keys[0])) return null;
  if (program === TINKLE) return () => drumIn(name) ?? 81;
  // (Programs write a piano into every file that says nothing else.)
  if (program) return null;
  const drum =
    drumIn(name) ?? (keys.length >= FEW && !/piano|voice/i.test(name) ? drumIn(words) : null);
  return drum === null ? null : () => drum;
}
