// How loud a page wants to be. A letter says it from its note on: p for piano,
// which is Italian for soft, f for forte, which is strong. A wedge that opens
// or closes says that it gets louder or softer on the way to the next letter.
// Here those signs become a line over time, in decibels, that whoever plays can
// follow: a key that is struck takes the loudness of its moment, and a note
// that somebody holds grows or fades under the wedge.

import { HAIR, TICKS_PER_QUARTER, TICKS_PER_WHOLE } from './ticks';

/**
 * What the letters are worth, in decibels, against mf, which is an ordinary stroke of the app. An
 * orchestra has more between its softest and its loudest than this. But a phone on a bus has not.
 */
export const LETTERS_OF_LOUDNESS = {
  pppp: -13,
  ppp: -11.5,
  pp: -9,
  p: -6,
  mp: -3,
  mf: 0,
  f: 3,
  ff: 6,
  fff: 8,
  ffff: 9.5,
} as const satisfies Readonly<Record<string, number>>;
export type LoudLetter = keyof typeof LETTERS_OF_LOUDNESS;

/** The wedges, by the names that they have in ABC writing: where one begins, and where it ends. */
export const GROWS = ['crescendo(', 'crescendo)'] as const;
export const FADES = ['diminuendo(', 'diminuendo)'] as const;
/** One stroke much harder than those around it. It stands for everybody on the staff. */
export const SUDDEN = 'sfz';
/** Strokes that stand out a little, each for the notes under it and nobody else, and by how much. */
const ACCENTS: Readonly<Record<string, number>> = { accent: 2.5, marcato: 3.5 };

/** A sign, and the note or rest that it stands at: from its beginning to its end, in ticks of the written page. */
export interface LoudSign {
  at: number;
  until: number;
  name: string;
}

export const isLetter = (name: string): name is LoudLetter => name in LETTERS_OF_LOUDNESS;
export const isAccent = (name: string): boolean => name in ACCENTS;
const isWedge = (name: string) => /^(crescendo|diminuendo)[()]$/.test(name);
export const isLoudSign = (name: string): boolean =>
  isLetter(name) || isWedge(name) || name === SUDDEN || isAccent(name);
/** Those among the signs of a note, as they are written in the text of a song. */
export const loudIn = (signs = ''): string[] =>
  [...signs.matchAll(/!([^!]+)!/g)].map(([, name]) => name!).filter(isLoudSign);

/** How loud it is over time: a level at each place, and straight from one to the next. Two at one place are a step. */
export interface LoudLine {
  at: readonly number[];
  level: readonly number[];
  /** The strokes that stand out, by where they are, in whole ticks. */
  sudden: ReadonlyMap<number, string>;
}

/** How far a wedge goes by itself, where no letter says it: from p to somewhere above mp. */
const WEDGE = 5;
/** How long a single stroke stands out while its note is held, at most, in ticks. */
const FALLS_WITHIN = TICKS_PER_QUARTER / 2;
const SOFTEST = LETTERS_OF_LOUDNESS.pppp;
const LOUDEST = LETTERS_OF_LOUDNESS.ffff;
const within = (level: number) => Math.min(LOUDEST, Math.max(SOFTEST, level));

/** What ends comes before what holds from here on, and that before what begins. */
const rank = (name: string) => (name.endsWith(')') ? 0 : name.endsWith('(') ? 2 : 1);

/**
 * A wedge that begins and ends at one note lies under that note alone: it
 * lasts as long as the note does. Two of them, one that opens and one that
 * closes, share it: a voice that swells and fades on one long note.
 */
function spread(signs: readonly LoudSign[]): LoudSign[] {
  const out: LoudSign[] = [];
  for (let i = 0; i < signs.length;) {
    const { at, until } = signs[i]!;
    let to = i;
    while (to < signs.length && signs[to]!.at === at) to += 1;
    const here = signs.slice(i, to);
    const alone = here.filter(({ name }, one) => {
      const end = name.replace('(', ')');
      return name.endsWith('(') && here.some((other, o) => o > one && other.name === end);
    });
    const ends = new Set(alone.map(({ name }) => name.replace('(', ')')));
    const each = (until - at) / Math.max(1, alone.length);
    alone.forEach(({ name }, one) => {
      const [from, over] = [at + one * each, at + (one + 1) * each];
      out.push({ at: from, until: over, name }, { at: over, until: over, name: [...ends][one]! });
    });
    out.push(...here.filter((one) => !alone.includes(one) && !ends.has(one.name)));
    i = to;
  }
  return out;
}

/** The line that signs describe. */
export function lineOf(signs: readonly LoudSign[]): LoudLine {
  const inOrder = [...signs].sort((a, b) => a.at - b.at || rank(a.name) - rank(b.name));
  const at: number[] = [];
  const level: number[] = [];
  const sudden = new Map<number, string>();
  let now = 0;
  const put = (place: number, to: number) => {
    if (at.at(-1) === place && now === to) return;
    at.push(place);
    level.push(to);
    now = to;
  };
  /** The wedge that is on its way. */
  let open: { at: number; from: number; way: 1 | -1 } | null = null;
  const close = (place: number, to = within(open!.from + open!.way * WEDGE)) => {
    if (place > open!.at) put(place, to);
    open = null;
  };
  inOrder.forEach(({ at: place, until, name }, i) => {
    if (name === SUDDEN) sudden.set(Math.round(place), name);
    else if (isLetter(name)) {
      const to = LETTERS_OF_LOUDNESS[name];
      // A wedge leads up to its letter, unless the letter says the contrary: "louder and louder, and then soft".
      if (open) close(place, (to - open.from) * open.way > 0 ? to : undefined);
      if (now !== to || at.length === 0) {
        put(place, now);
        put(place, to);
      }
    } else if (name.endsWith('(')) {
      if (open) close(place);
      put(place, now);
      open = { at: place, from: now, way: name === GROWS[0] ? 1 : -1 };
    } else if (open) {
      // The letter that it leads to stands under the same note as its end, or under the next one.
      const next = inOrder.slice(i + 1).find((one) => one.name !== SUDDEN);
      if (next && isLetter(next.name) && next.at <= until + HAIR) return;
      close(place);
    }
  });
  return { at, level, sudden };
}

/** The place in the line that holds at a moment: the last one that is not after it. */
function placeAt({ at }: LoudLine, moment: number): number {
  let from = 0;
  let to = at.length;
  while (from < to) {
    const mid = (from + to) >> 1;
    if (at[mid]! > moment + HAIR) to = mid;
    else from = mid + 1;
  }
  return from - 1;
}

export function levelAt(line: LoudLine, moment: number, place = placeAt(line, moment)): number {
  const { at, level } = line;
  if (place < 0) return 0;
  const [from, to] = [at[place]!, at[place + 1]];
  if (to === undefined || to - from <= HAIR) return level[place]!;
  const share = Math.min(1, Math.max(0, (moment - from) / (to - from)));
  return level[place]! + share * (level[place + 1]! - level[place]!);
}

/** How hard a stroke is that stands out: at least a letter louder. In a soft place much louder, but no louder than f. */
const struckAt = (level: number, name: string) =>
  level + (ACCENTS[name] ?? Math.max(3, Math.min(6, LETTERS_OF_LOUDNESS.f - level)));

/** How loud a note is at a place, in ticks. */
export interface Level {
  at: number;
  level: number;
}

/** How loud a note is: where it begins and, if that changes while it lasts, at each corner and where it ends. */
export function levelsIn(line: LoudLine, from: number, to: number): Level[] {
  const stands = line.sudden.get(Math.round(from));
  let place = placeAt(line, from);
  const out = [{ at: from, level: levelAt(line, from, place) }];
  if (stands) {
    out[0]!.level = struckAt(out[0]!.level, stands);
    const over = from + Math.min(FALLS_WITHIN, (to - from) / 2);
    place = placeAt(line, over);
    out.push({ at: over, level: levelAt(line, over, place) });
  }
  for (let i = place + 1; i < line.at.length && line.at[i]! < to - HAIR; i += 1)
    out.push({ at: line.at[i]!, level: line.level[i]! });
  out.push({ at: to, level: levelAt(line, to, placeAt(line, to - 2 * HAIR)) });
  // (A note under which nothing changes has one level.)
  return out.some(({ level }) => Math.abs(level - out[0]!.level) > 0.2) ? out : [out[0]!];
}

/** What there is to know of a voice, to find the signs that hold for it. */
export interface Standing {
  staff: number;
  /** Staves that belong to one instrument have the same number here. */
  brace?: number;
  name?: string;
  loud: readonly LoudSign[];
}

/** Two letters so near to each other that differ are meant for different hands, if that happens often. */
const AT_ODDS = TICKS_PER_WHOLE;

/** Whether two staves of one instrument say different things again and again: then each has its own signs. */
function isTorn(voices: readonly Standing[]): boolean {
  const letters = voices
    .flatMap(({ staff, loud }) => loud.map((sign) => ({ ...sign, staff })))
    .filter(({ name }) => isLetter(name))
    .sort((a, b) => a.at - b.at);
  const odd = letters.filter(({ at, name, staff }, i) => {
    const last = letters[i - 1];
    return last && last.staff !== staff && last.name !== name && at - last.at < AT_ODDS;
  });
  return odd.length > letters.length / 4;
}

/**
 * The line for each voice, or null where nothing is said for it. The signs of
 * a piano stand between its two staves and hold for both, whichever of them a
 * file puts them at. And whoever has none goes along with somebody who has: the
 * other hand of the same player, where a file writes the two as two of them, or
 * else the nearest staff, as a singer goes along with the piano.
 */
export function loudLines(voices: readonly Standing[]): (LoudLine | null)[] {
  const shared = voices.map((voice) => {
    const others = voices.filter(({ brace }) => brace !== undefined && brace === voice.brace);
    const isOne = !isTorn(others);
    return voices
      .filter((one) => one.staff === voice.staff || (isOne && others.includes(one)))
      .flatMap(({ loud }) => spread(loud.filter(({ name }) => !(name in ACCENTS))));
  });
  const lines = new Map<string, LoudLine>();
  return voices.map(({ name, staff, loud }, v) => {
    // (Of two that are equally near it is the one below.)
    const far = (o: number) => {
      const other = voices[o]!;
      if (o === v) return 0;
      return name && other.name === name ? 0.5 : Math.abs(other.staff - staff + 0.1);
    };
    const [from = v] = [...voices.keys()]
      .filter((o) => shared[o]!.length > 0)
      .sort((a, b) => far(a) - far(b));
    const signs = shared[from]!;
    const accents = loud.filter((one) => one.name in ACCENTS);
    if (signs.length === 0 && accents.length === 0) return null;
    // (Many voices of a page have one line. It is worked out once.)
    const key = signs.map((sign) => `${sign.at}${sign.name}`).join();
    const line = lines.get(key) ?? lineOf(signs);
    lines.set(key, line);
    if (accents.length === 0) return line;
    const own = accents.map(({ at, name: accent }) => [Math.round(at), accent] as const);
    return { ...line, sudden: new Map([...own, ...line.sudden]) };
  });
}

/** The loudest that a piece may become by its signs, in decibels above an ordinary stroke. */
const HEADROOM = 6;

/**
 * By how much everything in a piece is turned up or down, in decibels, so that all in all it is as
 * loud as one without signs: a piece that is soft from its first bar to its last would else be
 * hard to hear, and one that is loud throughout be too much.
 */
export function evened(notes: readonly { dur: number; loud: readonly Level[] }[]): number {
  let [power, time, most] = [0, 0, -Infinity];
  for (const { dur, loud } of notes) {
    // (A wedge counts as what lies in the middle between its ends.)
    const level = loud.reduce((sum, one) => sum + one.level, 0) / Math.max(1, loud.length);
    power += dur * 10 ** (level / 10);
    time += dur;
    most = loud.reduce((peak, one) => Math.max(peak, one.level), most);
  }
  return time > 0 ? Math.min(-10 * Math.log10(power / time), HEADROOM - most) : 0;
}

/** From decibels to what a loudness is multiplied by. */
export const timesOf = (decibels: number): number => 10 ** (decibels / 20);

/** How loud it is at a moment, of the levels of a note in their order. */
export function levelBy(loud: readonly Level[], moment: number): number {
  const after = loud.findIndex(({ at }) => at > moment);
  if (after <= 0) return (after === 0 ? loud[0] : loud.at(-1))?.level ?? 0;
  const [from, to] = [loud[after - 1]!, loud[after]!];
  return from.level + ((moment - from.at) / (to.at - from.at)) * (to.level - from.level);
}
