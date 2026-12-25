// The sum that the network consists of, done for many places at once.
//
// Nearly all of the network's work is one kind of sum: take some hundred
// numbers from here and there in a picture, multiply each by its weight, add
// them all up, and do the same again one row higher. A processor can do that
// for four rows in one go, but JavaScript has no way of telling it to.
// WebAssembly has: a second, much simpler language that every browser
// understands, whose words are nearly those of the processor. The program
// needed here is one loop inside another. So it is put together below by hand,
// byte by byte, and nothing else is needed to build it.
//
// In a browser that is too old for this the same sum is done in JavaScript. The
// answers are the same, it only takes several times as long.

export interface Sums {
  /** Room for so many numbers, in which the sums can read and write. */
  room(count: number): Float32Array;
  /**
   * For each row: `start`, and for each weight the number at its place, one further on with every row, times
   * the weight. The places are counted from `from` in `given`, in bytes, four to a number. More rows than are
   * asked for may be written, up to the next multiple of `AT_ONCE`, and mean nothing.
   */
  add(
    out: Float32Array,
    rows: number,
    given: Float32Array,
    from: number,
    places: Int32Array,
    weights: Float32Array,
    start: number,
  ): void;
  /** Places as `add` wants them. */
  places(count: number): Int32Array;
}

/** So many rows are added up at once. */
export const AT_ONCE = 32;

/** Whole numbers as WebAssembly writes them: seven bits to a byte, the last byte below 128. */
function whole(value: number): number[] {
  const out: number[] = [];
  let left = value;
  do {
    out.push((left % 128) + (left >= 128 ? 128 : 0));
    left = Math.floor(left / 128);
  } while (left > 0);
  return out;
}

/** The words of WebAssembly that are used here. */
const put = (name: number) => [0x20, name];
const keep = (name: number) => [0x21, name];
const number = (value: number) => {
  // (Seven bits, the highest of which is a sign: so that it stays 0, 64 needs two bytes.)
  const bytes = whole(value);
  const last = bytes.at(-1)!;
  return [0x41, ...(last < 64 ? bytes : [...bytes.slice(0, -1), last + 128, 0])];
};
const plus = [0x6a];
const isLess = [0x49];
const readPlace = [0x28, 2, 0];
const vector = (word: number, ...rest: number[]) => [0xfd, ...whole(word), ...rest];
const readFour = (further: number) => vector(0x00, 2, ...whole(further));
const readOneForAll = vector(0x09, 2, 0);
const writeFour = (further: number) => vector(0x0b, 2, ...whole(further));
const oneForAll = vector(0x13);
const addFour = vector(0xe4);
const timesFour = vector(0xe6);
const LOOP = [0x03, 0x40];
const again = [0x0d, 0];
const END = 0x0b;
const WHOLE = 0x7f;
const FRACTION = 0x7d;
const FOUR = 0x7b;

/** The program: `add` as above, with every place and length in bytes. */
function program(): Uint8Array<ArrayBuffer> {
  // What it is given, and what it keeps for itself.
  const [out, long, given, places, weights, count, start] = [0, 1, 2, 3, 4, 5, 6];
  const [row, term, at, weight, firstSum] = [7, 8, 9, 10, 11];
  const sums = Array.from({ length: AT_ONCE / 4 }, (_, i) => firstSum! + i);
  const body = [
    // for each 32 rows
    ...LOOP,
    ...sums.flatMap((sum) => [...put(start!), ...oneForAll, ...keep(sum)]),
    ...number(0),
    ...keep(term!),
    // for each weight
    ...LOOP,
    ...[...put(places!), ...put(term!), ...plus, ...readPlace],
    ...[...put(given!), ...plus, ...put(row!), ...plus, ...keep(at!)],
    ...[...put(weights!), ...put(term!), ...plus, ...readOneForAll, ...keep(weight!)],
    ...sums.flatMap((sum, i) => [
      ...put(sum),
      ...[...put(at!), ...readFour(16 * i), ...put(weight!), ...timesFour],
      ...[...addFour, ...keep(sum)],
    ]),
    ...[...put(term!), ...number(4), ...plus, ...keep(term!)],
    ...[...put(term!), ...put(count!), ...isLess, ...again],
    END,
    ...sums.flatMap((sum, i) => [
      ...[...put(out!), ...put(row!), ...plus],
      ...[...put(sum), ...writeFour(16 * i)],
    ]),
    ...[...put(row!), ...number(4 * AT_ONCE), ...plus, ...keep(row!)],
    ...[...put(row!), ...put(long!), ...isLess, ...again],
    END,
  ];
  const own = [2, 3, WHOLE, 1 + sums.length, FOUR];
  const code = [...own, ...body, END];
  const section = (kind: number, content: number[]) => [kind, ...whole(content.length), ...content];
  const named = (name: string) => [name.length, ...[...name].map((letter) => letter.charCodeAt(0))];
  return Uint8Array.from([
    ...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
    // One kind of function: six whole numbers and a fraction go in, nothing comes out.
    ...section(1, [1, 0x60, 7, WHOLE, WHOLE, WHOLE, WHOLE, WHOLE, WHOLE, FRACTION, 0]),
    // The room is lent to it.
    ...section(2, [1, ...named('its'), ...named('room'), 2, 0, 1]),
    ...section(3, [1, 0]),
    ...section(7, [1, ...named('add'), 0, 0]),
    ...section(10, [1, ...whole(code.length), ...code]),
  ]);
}

/** Bytes in a page of WebAssembly's memory. */
const PAGE = 65_536;

/** The sums done by the processor four at a time. Null where the browser cannot do that. */
export function fastSums(bytes: number): Sums | null {
  try {
    const memory = new WebAssembly.Memory({ initial: Math.ceil(bytes / PAGE) + 1 });
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(program()), {
      its: { room: memory },
    });
    const add = exports.add as (...all: number[]) => void;
    let used = 0;
    const lend = (count: number) => {
      const at = used;
      used += Math.ceil(count / 4) * 16;
      if (used > bytes) throw new RangeError('No room left');
      return at;
    };
    return {
      room: (count) => new Float32Array(memory.buffer, lend(count), count),
      places: (count) => new Int32Array(memory.buffer, lend(count), count),
      add: (out, rows, given, from, places, weights, start) =>
        add(
          out.byteOffset,
          4 * rows,
          given.byteOffset + 4 * from,
          places.byteOffset,
          weights.byteOffset,
          4 * weights.length,
          start,
        ),
    };
  } catch (error) {
    if (error instanceof RangeError) throw error;
    return null;
  }
}

/** The same sums in JavaScript. */
export function plainSums(): Sums {
  const sums = new Float64Array(1024);
  return {
    room: (count) => new Float32Array(count),
    places: (count) => new Int32Array(count),
    add(out, rows, given, from, places, weights, start) {
      sums.fill(start, 0, rows);
      let n = 0;
      // Four weights at a time: a computer is faster at adding up than at fetching.
      for (; n + 4 <= weights.length; n += 4) {
        const [a, b, c, d] = [weights[n]!, weights[n + 1]!, weights[n + 2]!, weights[n + 3]!];
        const p = from + places[n]! / 4;
        const q = from + places[n + 1]! / 4;
        const s = from + places[n + 2]! / 4;
        const t = from + places[n + 3]! / 4;
        for (let r = 0; r < rows; r += 1)
          sums[r] =
            sums[r]! +
            a * given[p + r]! +
            b * given[q + r]! +
            c * given[s + r]! +
            d * given[t + r]!;
      }
      for (; n < weights.length; n += 1) {
        const p = from + places[n]! / 4;
        for (let r = 0; r < rows; r += 1) sums[r] = sums[r]! + weights[n]! * given[p + r]!;
      }
      for (let r = 0; r < rows; r += 1) out[r] = sums[r]!;
    },
  };
}
