// The drums of a file. A file numbers its drums by a list that all MIDI
// instruments share: 36 is the kick, 38 the snare, 42 the closed hi-hat. This
// says what each number is called and which recording of the kit plays it
// (borrowed/instruments/drums.flac, made by scripts/drums.py).
//
// A drum does not sound the same struck softly and struck hard: a soft stroke
// is not only quieter, it is duller. So the main drums were kept at two or
// three strengths, and a stroke takes the recording that is nearest to it.

/** One stroke on a drum. */
/** The name of the file with the kit's recordings, among the files of the instruments. */
export const DRUMS_FILE = 'drums';

export interface DrumHit {
  /** Where in its bar, in ticks from the bar's beginning. */
  at: number;
  /** Which drum, by its number in the list that all MIDI instruments share. */
  key: number;
  /** How hard, from 1 to 127 as MIDI counts. 100 is a firm stroke. */
  loud: number;
}

/** The recordings there are. */
export const DRUM_SOUNDS = [
  'kick-soft',
  'kick',
  'snare-ghost',
  'snare-soft',
  'snare',
  'rimshot',
  'stick',
  'hat-soft',
  'hat',
  'hat-again',
  'hat-hard',
  'pedal',
  'open',
  'tom-high-soft',
  'tom-high',
  'tom-low-soft',
  'tom-low',
  'crash',
  'sizzle',
  'crash-flat',
  'ride',
  'ride-flat',
  'bell',
  'clap',
  'tambourine',
  'cowbell',
  'vibraslap',
  'bongo-high',
  'bongo-low',
  'conga-mute',
  'conga',
  'conga-low',
  'agogo-high',
  'agogo-low',
  'cabasa',
  'shaker',
  'whistle',
  'whistle-long',
  'guiro',
  'guiro-long',
  'claves',
  'triangle-mute',
  'triangle',
  'sleighbells',
  'belltree',
] as const;
export type DrumSound = (typeof DRUM_SOUNDS)[number];

interface Piece {
  name: string;
  /** Its recordings from the softest stroke to the hardest. */
  sounds: readonly DrumSound[];
  /** From which strength on the second is taken, and the third. */
  from?: readonly number[];
  /** Every other stroke of middle strength takes this one: two strokes in a row are never quite the same. */
  again?: DrumSound;
  /** Half steps higher or lower than recorded: a kit has two toms here, and a file may have six. */
  tuned?: number;
  /** Seconds after which it is damped, where it is shorter than its recording. */
  short?: number;
}

const one = (name: string, sound: DrumSound, tuned = 0, short?: number): Piece => ({
  name,
  sounds: [sound],
  ...(tuned ? { tuned } : {}),
  ...(short ? { short } : {}),
});
const kick = (name: string, tuned = 0): Piece => ({
  name,
  sounds: ['kick-soft', 'kick'],
  from: [70],
  ...(tuned ? { tuned } : {}),
});
const snare = (name: string, tuned = 0): Piece => ({
  name,
  sounds: ['snare-ghost', 'snare-soft', 'snare'],
  from: [45, 92],
  ...(tuned ? { tuned } : {}),
});
const tom = (name: string, which: 'high' | 'low', tuned: number, short?: number): Piece => ({
  name,
  sounds: [`tom-${which}-soft`, `tom-${which}`],
  from: [80],
  ...(tuned ? { tuned } : {}),
  ...(short ? { short } : {}),
});

/** Every drum the kit can play, by its number. The names are those of the shared list, in plain words. */
const PIECES: Readonly<Record<number, Piece>> = {
  28: one('Slap', 'clap', 3),
  31: one('Sticks', 'stick', 4),
  32: one('Click', 'stick', 7),
  33: one('Metronome click', 'stick', 7),
  34: one('Metronome bell', 'triangle-mute'),
  35: kick('Low kick', -1),
  36: kick('Kick'),
  37: one('Side stick', 'stick'),
  38: snare('Snare'),
  39: one('Clap', 'clap'),
  // (Most drum programs keep the stroke on head and rim together here.)
  40: { name: 'Rimshot', sounds: ['snare-ghost', 'snare-soft', 'rimshot'], from: [45, 92] },
  41: tom('Low floor tom', 'low', -3),
  42: {
    name: 'Closed hi-hat',
    sounds: ['hat-soft', 'hat', 'hat-hard'],
    from: [55, 110],
    again: 'hat-again',
  },
  43: tom('Floor tom', 'low', 0),
  44: one('Hi-hat by foot', 'pedal'),
  45: tom('Low tom', 'low', 3),
  46: one('Open hi-hat', 'open'),
  47: tom('Middle tom', 'high', -3),
  48: tom('High-middle tom', 'high', 0),
  49: one('Crash', 'crash'),
  50: tom('High tom', 'high', 2),
  51: one('Ride', 'ride'),
  52: one('China cymbal', 'sizzle'),
  53: one('Ride bell', 'bell'),
  54: one('Tambourine', 'tambourine'),
  55: one('Splash', 'crash', 5, 1.2),
  56: one('Cowbell', 'cowbell'),
  57: one('Second crash', 'crash-flat'),
  58: one('Vibraslap', 'vibraslap'),
  59: one('Second ride', 'ride-flat'),
  60: one('High bongo', 'bongo-high'),
  61: one('Low bongo', 'bongo-low'),
  62: one('Conga, muted', 'conga-mute'),
  63: one('Conga', 'conga'),
  64: one('Low conga', 'conga-low'),
  65: tom('High timbale', 'high', 5, 0.5),
  66: tom('Low timbale', 'high', 2, 0.6),
  67: one('High agogo', 'agogo-high'),
  68: one('Low agogo', 'agogo-low'),
  69: one('Cabasa', 'cabasa'),
  70: one('Maracas', 'shaker', 2),
  71: one('Short whistle', 'whistle'),
  72: one('Long whistle', 'whistle-long'),
  73: one('Short guiro', 'guiro'),
  74: one('Long guiro', 'guiro-long'),
  75: one('Claves', 'claves'),
  76: one('High wood block', 'claves', -7),
  77: one('Low wood block', 'claves', -12),
  80: one('Triangle, muted', 'triangle-mute'),
  81: one('Triangle', 'triangle'),
  82: one('Shaker', 'shaker'),
  83: one('Sleigh bells', 'sleighbells'),
  84: one('Bell tree', 'belltree'),
  85: one('Castanets', 'claves', 5),
  86: tom('Surdo, muted', 'low', -7, 0.4),
  87: tom('Surdo', 'low', -7),
};

/** The numbers of all drums the kit can play, from the lowest. */
export const DRUM_KEYS: readonly number[] = Object.keys(PIECES).map(Number);

/** Whether the kit has a sound for a drum. A few noises of the shared list are no drums, and it has none for them. */
export const isDrum = (key: number): boolean => PIECES[key] !== undefined;

/** Whether a drum is a skin that is beaten with a stick. Those carry a band: they are far louder than metal and wood. */
export const isSkin = (key: number): boolean =>
  /^(kick|snare|tom)/.test(PIECES[key]?.sounds[0] ?? '');

/** What a drum is called. */
export const drumName = (key: number): string => PIECES[key]?.name ?? `Drum ${key}`;

/** The numbers a hi-hat is played by: a closed one and the foot end an open one that still rings. */
export const OPEN_HAT = 46;
const CLOSES_HAT: ReadonlySet<number> = new Set([42, 44]);
export const closesHat = (key: number): boolean => CLOSES_HAT.has(key);

/** A firm stroke. What a notation file calls an ordinary note is played like this. */
export const FIRM = 100;
/** A stroke that is written with an accent, and one in brackets that is hardly struck at all. */
export const ACCENT = 122;
export const GHOST = 40;

/** How loud a stroke is beside a firm one. A stroke half as hard is a good deal less than half as loud. */
export const strengthOf = (loud: number): number =>
  (Math.min(127, Math.max(1, loud)) / FIRM) ** 1.5;

export interface Stroke {
  sound: DrumSound;
  /** How much faster it runs than it was recorded: 1 as it is. */
  speed: number;
  /** How loud beside a firm stroke on the same drum. */
  strength: number;
  /** Seconds after which it is damped, where that is sooner than its recording ends. */
  short?: number;
}

/**
 * Which recording plays a stroke, and how. `turn` counts the strokes on this
 * drum so far: of two strokes in a row the second takes another recording
 * where there is one.
 */
export function strokeFor(key: number, loud: number, turn = 0): Stroke | null {
  const piece = PIECES[key];
  if (!piece) return null;
  const { sounds, from = [], again, tuned = 0, short } = piece;
  let which = 0;
  while (which < from.length && loud >= from[which]!) which += 1;
  const isMiddle = sounds.length === 3 && which === 1;
  const sound =
    again && isMiddle && turn % 2 === 1 ? again : sounds[Math.min(which, sounds.length - 1)]!;
  return {
    sound,
    speed: 2 ** (tuned / 12),
    strength: strengthOf(loud),
    ...(short ? { short } : {}),
  };
}

// ---- the grid ---------------------------------------------------------------------

/** A step of the grid on which drums are written: a sixteenth note, in the ticks that a score counts in. */
export const STEP = 5040;

/** How many steps a bar of so many ticks has: sixteen in four-four time, twelve in three-four. */
export const stepsIn = (barTicks: number): number => Math.max(1, Math.round(barTicks / STEP));

/** The step a stroke belongs to: the nearest one, and the last where it lies after that. */
export const stepOf = (at: number, steps: number): number =>
  Math.min(steps - 1, Math.max(0, Math.round(at / STEP)));

/** Whether a stroke lies on its step, or between two as a triplet or a quick roll does. */
export const isOnStep = (at: number): boolean => Math.abs(at - Math.round(at / STEP) * STEP) < 2;

/** The strokes of one drum in a bar, step by step: the loudest that belongs to each, or null. */
export function rowOf(hits: readonly DrumHit[], key: number, steps: number): (DrumHit | null)[] {
  const row: (DrumHit | null)[] = Array.from({ length: steps }, () => null);
  for (const hit of hits) {
    if (hit.key !== key) continue;
    const step = stepOf(hit.at, steps);
    if (!row[step] || hit.loud > row[step].loud) row[step] = hit;
  }
  return row;
}

/** The drums that are struck anywhere in a piece, the lowest number first. */
export function drumsUsed(bars: readonly (readonly DrumHit[] | undefined)[]): number[] {
  const used = new Set<number>();
  for (const hits of bars) for (const { key } of hits ?? []) used.add(key);
  return [...used].sort((a, b) => a - b);
}

const inOrder = (hits: readonly DrumHit[]): DrumHit[] =>
  [...hits].sort((a, b) => a.at - b.at || a.key - b.key);

/**
 * A bar with one step of one drum changed. A step that is empty gets a stroke
 * of the given strength. A stroke of that very strength is taken away, and one
 * of another strength is changed to it.
 */
export function withStep(
  hits: readonly DrumHit[],
  key: number,
  step: number,
  steps: number,
  loud: number,
): DrumHit[] {
  const there = hits.filter((hit) => hit.key === key && stepOf(hit.at, steps) === step);
  const rest = hits.filter((hit) => !there.includes(hit));
  if (there.length > 0 && there.every((hit) => hit.loud === loud)) return inOrder(rest);
  return inOrder([...rest, { at: step * STEP, key, loud }]);
}

/** The strokes of a bar that lie in it: one that a file put past its end is left out. */
export const withinBar = (hits: readonly DrumHit[], barTicks: number): DrumHit[] =>
  inOrder(hits.filter(({ at }) => at >= 0 && at < barTicks - 1));

/**
 * The strokes that a file has, bar by bar, as what a piece keeps of them: in
 * the order in which they come, none past the end of its bar, and none of a
 * noise that the kit has no drum for. `left` says how many of those there were.
 */
export function keptDrums(
  bars: readonly (readonly DrumHit[] | undefined)[],
  lengths: readonly number[],
): { bars: (DrumHit[] | undefined)[]; left: number } {
  let left = 0;
  const kept = bars.map((hits, b) => {
    if (!hits) return undefined;
    const known = hits.filter(({ key }) => isDrum(key));
    left += hits.length - known.length;
    const inside = withinBar(known, lengths[b] ?? 0).map(({ at, key, loud }) => ({
      at: Math.round(at),
      key,
      loud: Math.min(127, Math.max(1, Math.round(loud))),
    }));
    return inside.length ? inside : undefined;
  });
  return { bars: kept, left };
}

// ---- as text ------------------------------------------------------------------------

/**
 * The drums of a piece as one line of its text. Most bars of a drum part are
 * the same as another one, so each kind of bar is written once, as its
 * strokes one after the other (where, which drum, how hard), and then for each
 * bar which kind it is: -1 for a bar without drums.
 */
export function drumsToText(bars: readonly (readonly DrumHit[] | undefined)[]): string | null {
  if (!bars.some((hits) => hits && hits.length > 0)) return null;
  const kinds: number[][] = [];
  const known = new Map<string, number>();
  const which = bars.map((hits) => {
    if (!hits || hits.length === 0) return -1;
    const flat = inOrder(hits).flatMap(({ at, key, loud }) => [Math.round(at), key, loud]);
    const text = flat.join(',');
    let kind = known.get(text);
    if (kind === undefined) {
      kind = kinds.length;
      kinds.push(flat);
      known.set(text, kind);
    }
    return kind;
  });
  return JSON.stringify({ kinds, bars: which });
}

/** The line of a song's text that holds its drums. Whatever draws the notes passes over it. */
const LINE = /^% reprise-drums (\{.*\})[ \t]*$/m;

/** What a text says of its drums, bar by bar in the order in which its bars stand: nothing for a text without drums. */
export function drumsIn(abc: string): (DrumHit[] | undefined)[] {
  const found = LINE.exec(abc);
  return (found && drumsFromText(found[1]!)) || [];
}

/** The line itself, for a list of bars, or nothing where no bar has drums. */
export function drumsLine(bars: readonly (readonly DrumHit[] | undefined)[]): string | null {
  const text = drumsToText(bars);
  return text ? `% reprise-drums ${text}` : null;
}

/** The same text with other drums, or with none. */
export function withDrums(abc: string, bars: readonly (readonly DrumHit[] | undefined)[]): string {
  const line = drumsLine(bars);
  if (LINE.test(abc)) {
    if (line) return abc.replace(LINE, () => line);
    return abc.replace(/^% reprise-drums \{.*\}[ \t]*\r?\n?/m, '');
  }
  if (!line) return abc;
  // Before the time signature: every tune has one, and nothing that draws it minds a remark there.
  return /^M:/m.test(abc) ? abc.replace(/^M:/m, () => `${line}\nM:`) : `${line}\n${abc}`;
}

/** Reads such a line: the strokes of each bar, or nothing where the text is not what it should be. */
export function drumsFromText(text: string): (DrumHit[] | undefined)[] | null {
  try {
    const said = JSON.parse(text) as { kinds?: unknown; bars?: unknown };
    if (!Array.isArray(said.kinds) || !Array.isArray(said.bars)) return null;
    const kinds = said.kinds.map((flat: unknown): DrumHit[] => {
      if (!Array.isArray(flat)) throw new Error('not a list');
      const hits: DrumHit[] = [];
      for (let i = 0; i + 2 < flat.length; i += 3) {
        const [at, key, loud] = [flat[i], flat[i + 1], flat[i + 2]] as [unknown, unknown, unknown];
        if (typeof at !== 'number' || typeof key !== 'number' || typeof loud !== 'number')
          throw new Error('not a number');
        if (at < 0 || !Number.isInteger(key) || key < 0 || key > 127) throw new Error('no drum');
        hits.push({ at, key, loud: Math.min(127, Math.max(1, Math.round(loud))) });
      }
      return hits;
    });
    return said.bars.map((kind: unknown) =>
      typeof kind === 'number' && kinds[kind]?.length
        ? kinds[kind].map((hit) => ({ ...hit }))
        : undefined,
    );
  } catch {
    return null;
  }
}
