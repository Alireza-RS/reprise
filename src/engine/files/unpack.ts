// Unpacks deflated bytes at once. The browser has a way of its own (see
// `inflate` in zip.ts), but that one answers later, and the texts of the lessons
// are needed the moment the app starts. The format is described in RFC 1951.

/** A run that comes again: from which length on each sign stands for it, and how many more bits say how much longer it is. */
const RUNS = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
  163, 195, 227, 258,
];
const runBits = (sign: number) => (sign < 8 || sign === 28 ? 0 : (sign >> 2) - 1);
/** And how far back it was: 1, 2, 3, 4, 5, 7, 9, 13, 17, 25 and so on. */
const backBits = (sign: number) => (sign < 4 ? 0 : (sign >> 1) - 1);
const backFrom = (sign: number) => (sign < 4 ? sign + 1 : ((2 + (sign & 1)) << backBits(sign)) + 1);
/** The order in which the lengths of the codes for the lengths of the codes are written. */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** For whatever bits come next: which sign they begin with, and in the last four bits how long its code is. */
interface Codes {
  table: Uint16Array;
  /** So many bits are looked at. */
  longest: number;
}

/** Short codes come before long ones, and among those of one length the signs keep their order. */
function codesOf(lengths: readonly number[]): Codes {
  const longest = lengths.reduce((most, length) => Math.max(most, length), 1);
  const table = new Uint16Array(1 << longest);
  let code = 0;
  for (let length = 1; length <= longest; length += 1) {
    for (const [sign, own] of lengths.entries()) {
      if (own !== length) continue;
      // (A code is written from its highest bit on, and everything else from its lowest.)
      let turned = 0;
      for (let i = 0; i < length; i += 1) turned |= ((code >> i) & 1) << (length - 1 - i);
      for (let i = turned; i < table.length; i += 1 << length) table[i] = (sign << 4) | length;
      code += 1;
    }
    code <<= 1;
  }
  return { table, longest };
}

const times = (length: number, much: number): number[] => Array<number>(much).fill(length);
/** The codes that need not be written down, because everybody knows them. */
const known = () => ({
  signs: codesOf([...times(8, 144), ...times(9, 112), ...times(7, 24), ...times(8, 8)]),
  backs: codesOf(times(5, 30)),
});

const DAMAGED = 'What was packed is damaged.';

/** What was packed into these bytes, as many as came to `size`. */
export function unpacked(packed: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let to = 0;
  let at = 0;
  let held = 0;
  let holds = 0;

  /** Sees to it that so many bits are at hand. (The last code may be shorter than what is looked at: noughts stand in for the rest.) */
  const have = (many: number) => {
    while (holds < many) {
      if (at > packed.length + 2) throw new Error(DAMAGED);
      held |= (packed[at++] ?? 0) << holds;
      holds += 8;
    }
  };
  const taken = (many: number): number => {
    have(many);
    const own = held & ((1 << many) - 1);
    held >>>= many;
    holds -= many;
    return own;
  };
  const sign = ({ table, longest }: Codes): number => {
    have(longest);
    const found = table[held & (table.length - 1)]!;
    if (found === 0) throw new Error(DAMAGED);
    taken(found & 15);
    return found >> 4;
  };
  const written = (): { signs: Codes; backs: Codes } => {
    const [signs, backs, own] = [taken(5) + 257, taken(5) + 1, taken(4) + 4];
    const short = times(0, ORDER.length);
    for (const place of ORDER.slice(0, own)) short[place] = taken(3);
    const codes = codesOf(short);
    const lengths: number[] = [];
    while (lengths.length < signs + backs) {
      const next = sign(codes);
      if (next < 16) lengths.push(next);
      else if (next === 16) lengths.push(...times(lengths.at(-1) ?? 0, 3 + taken(2)));
      else lengths.push(...times(0, next === 17 ? 3 + taken(3) : 11 + taken(7)));
    }
    return { signs: codesOf(lengths.slice(0, signs)), backs: codesOf(lengths.slice(signs)) };
  };

  for (let isLast = false; !isLast;) {
    isLast = taken(1) === 1;
    const how = taken(2);
    if (how === 0) {
      // Bytes that are not packed: they begin with a whole byte, and say twice how many they are.
      at -= holds >> 3;
      held = holds = 0;
      const many = taken(16);
      taken(16);
      out.set(packed.subarray(at, at + many), to);
      at += many;
      to += many;
      continue;
    }
    const { signs, backs } = how === 1 ? known() : written();
    for (;;) {
      const next = sign(signs);
      if (next === 256) break;
      if (next < 256) {
        out[to++] = next;
        continue;
      }
      const run = RUNS[next - 257]! + taken(runBits(next - 257));
      const far = sign(backs);
      const back = backFrom(far) + taken(backBits(far));
      // (A run may reach into itself: then it says the same again.)
      for (const end = to + run; to < end; to += 1) out[to] = out[to - back]!;
    }
  }
  if (to !== size) throw new Error(DAMAGED);
  return out;
}

/** A text that was packed and written in letters (base64), as many bytes long as `size` says. */
export function unpackedText(packed: string, size: number): string {
  const letters = atob(packed);
  const bytes = new Uint8Array(letters.length);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = letters.charCodeAt(i);
  return new TextDecoder().decode(unpacked(bytes, size));
}
