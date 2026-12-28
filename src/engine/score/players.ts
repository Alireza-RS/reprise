// Who plays a part. A file says it in one of two ways. Either it gives the part a
// name, in whatever language its typist wrote ("Violino II", "Bratsche", "Fl."),
// or it gives it a number from the list of 128 sounds that keyboards and sound
// cards have shared since 1991 (General MIDI). From either, this finds the one of
// the app's recorded instruments that comes nearest, and says nothing where the
// piano is meant or nothing is known: then the piano plays.

/** Those who sing alone, from the highest to the lowest (borrowed/singers). A "bass" is an instrument here. */
export const SINGERS = ['soprano', 'alto', 'tenor', 'baritone', 'basso'] as const;
export type Singer = (typeof SINGERS)[number];

/** The instruments of which the app has recordings (see borrowed/instruments), the choir (borrowed/choir), and the singers. */
export const INSTRUMENTS = [
  'violin',
  'violins',
  'viola',
  'cello',
  'bass',
  'flute',
  'oboe',
  'clarinet',
  'bassoon',
  'trumpet',
  'horn',
  'trombone',
  'tuba',
  'recorder',
  'organ',
  'guitar',
  'harp',
  'harpsichord',
  'marimba',
  'xylophone',
  'glockenspiel',
  'vibraphone',
  'pluckedbass',
  'kettledrums',
  'choir',
  ...SINGERS,
] as const;
export type Instrument = (typeof INSTRUMENTS)[number];

export const isSinger = (one: string | null | undefined): one is Singer =>
  (SINGERS as readonly (string | null | undefined)[]).includes(one);
/** Whether it is somebody who sings: one person, or all of a choir. */
export const isVoice = (one: string | null | undefined): one is Singer | 'choir' =>
  one === 'choir' || isSinger(one);

/** Some have a second file, in which they play softly or hard, or are somebody else with the same instrument. It goes by their name and one of these. */
export const isManner = (file: string): boolean => /-(soft|loud|\d)$/.test(file);

/** As they are said in a sentence: "the recordings of the double bass". */
export const CALLED: Record<Instrument, string> = {
  violin: 'violin',
  // The group of them in an orchestra. (There is no single viola or cello among the recordings:
  // those are groups under the name of one.)
  violins: 'violins',
  viola: 'viola',
  cello: 'cello',
  bass: 'double bass',
  flute: 'flute',
  oboe: 'oboe',
  clarinet: 'clarinet',
  bassoon: 'bassoon',
  trumpet: 'trumpet',
  horn: 'horn',
  trombone: 'trombone',
  tuba: 'tuba',
  recorder: 'recorder',
  organ: 'organ',
  guitar: 'guitar',
  harp: 'harp',
  harpsichord: 'harpsichord',
  marimba: 'marimba',
  xylophone: 'xylophone',
  glockenspiel: 'glockenspiel',
  vibraphone: 'vibraphone',
  pluckedbass: 'plucked bass',
  kettledrums: 'kettledrums',
  choir: 'choir',
  soprano: 'soprano',
  alto: 'alto',
  tenor: 'tenor',
  baritone: 'baritone',
  basso: 'bass singer',
};

/** What a file says of a part: its name, and the number of its sound where it gives one. */
export interface PartSays {
  name?: string;
  /** In General MIDI's list, counted from 0. */
  program?: number;
  /** On which staff it stands, where two voices may share one. Otherwise each has its own. */
  staff?: number;
}

/**
 * A kind of player of which there are several sizes: which one it is shows in
 * how high the part lies. `deep` is a part that is only called "bass", which a
 * singer may be, or the largest of the strings. A saxophone is none of the
 * recordings: no free one was good enough. The clarinet comes nearest, with one
 * reed like it, and for the low ones the bassoon.
 */
type Group = 'strings' | 'brass' | 'voice' | 'plucked' | 'deep' | 'saxophone';
export type Plays = Instrument | Group | null;
const GROUPS: readonly string[] = ['strings', 'brass', 'voice', 'plucked', 'deep', 'saxophone'];

/**
 * Which size of a group plays a part whose middle note is this key (60 is
 * middle C). A choir has all its voices, from the bass to the soprano.
 */
function sized(group: Group, middle: number): Instrument {
  if (group === 'voice') return 'choir';
  if (group === 'saxophone') return 'clarinet';
  if (group === 'brass')
    return middle >= 62 ? 'trumpet' : middle >= 53 ? 'horn' : middle >= 43 ? 'trombone' : 'tuba';
  if (group === 'plucked') return middle >= 50 ? 'harp' : 'pluckedbass';
  // A man who sings bass lies about an octave above the instrument of that name.
  if (group === 'deep') return middle >= 45 ? 'cello' : 'bass';
  if (middle >= 64) return 'violin';
  if (middle >= 55) return 'viola';
  return middle >= 43 ? 'cello' : 'bass';
}

/**
 * General MIDI's list, as stretches of numbers counted from 0. What is not
 * here is a piano (0 to 5), a sound that no instrument makes (the synthesisers
 * from 80 to 103), or a drum.
 */
const NUMBERED: readonly (readonly [from: number, to: number, plays: Plays])[] = [
  [6, 7, 'harpsichord'],
  [8, 10, 'glockenspiel'],
  [11, 11, 'vibraphone'],
  [12, 12, 'marimba'],
  [13, 13, 'xylophone'],
  [15, 15, 'harp'],
  // Accordions and the mouth organ are small organs: reeds, and air that does not run out.
  [16, 23, 'organ'],
  [24, 31, 'guitar'],
  [32, 39, 'pluckedbass'],
  [40, 40, 'violin'],
  [41, 41, 'viola'],
  [42, 42, 'cello'],
  [43, 43, 'bass'],
  [44, 44, 'strings'],
  [45, 45, 'plucked'],
  [46, 46, 'harp'],
  [47, 47, 'kettledrums'],
  [48, 51, 'strings'],
  [52, 54, 'voice'],
  [56, 56, 'trumpet'],
  [57, 57, 'trombone'],
  [58, 58, 'tuba'],
  [59, 59, 'trumpet'],
  [60, 60, 'horn'],
  [61, 63, 'brass'],
  [64, 67, 'saxophone'],
  [68, 69, 'oboe'],
  [70, 70, 'bassoon'],
  [71, 71, 'clarinet'],
  [72, 73, 'flute'],
  [74, 74, 'recorder'],
  [75, 77, 'flute'],
  [78, 79, 'recorder'],
  // Two synthesisers that sing.
  [85, 85, 'voice'],
  [91, 91, 'voice'],
  [104, 106, 'guitar'],
  [107, 107, 'harp'],
  [108, 108, 'marimba'],
  [109, 109, 'oboe'],
  [110, 110, 'violin'],
  [111, 111, 'oboe'],
  [112, 112, 'glockenspiel'],
  [114, 114, 'marimba'],
];

/**
 * What the sound with a number is called, where that number is one
 * instrument's and no family's: for a part whose file sets a sound and gives
 * no name. These are General MIDI's own names, also where another instrument
 * plays the part here (an English horn is played by the oboe).
 */
const SOUNDS: Readonly<Record<number, string>> = {
  6: 'Harpsichord',
  7: 'Clavinet',
  8: 'Celesta',
  9: 'Glockenspiel',
  10: 'Music box',
  11: 'Vibraphone',
  12: 'Marimba',
  13: 'Xylophone',
  14: 'Tubular bells',
  15: 'Dulcimer',
  21: 'Accordion',
  22: 'Harmonica',
  23: 'Accordion',
  40: 'Violin',
  41: 'Viola',
  42: 'Cello',
  43: 'Double bass',
  45: 'Plucked strings',
  46: 'Harp',
  47: 'Kettledrums',
  56: 'Trumpet',
  57: 'Trombone',
  58: 'Tuba',
  59: 'Muted trumpet',
  60: 'Horn',
  64: 'Soprano saxophone',
  65: 'Alto saxophone',
  66: 'Tenor saxophone',
  67: 'Baritone saxophone',
  68: 'Oboe',
  69: 'English horn',
  70: 'Bassoon',
  71: 'Clarinet',
  72: 'Piccolo',
  73: 'Flute',
  74: 'Recorder',
  75: 'Pan flute',
  77: 'Shakuhachi',
  78: 'Whistle',
  79: 'Ocarina',
  104: 'Sitar',
  105: 'Banjo',
  106: 'Shamisen',
  107: 'Koto',
  108: 'Kalimba',
  109: 'Bagpipe',
  110: 'Fiddle',
  112: 'Small bell',
  114: 'Steel drums',
};

export const soundNamed = (program: number): string | null => SOUNDS[program] ?? null;

/**
 * The two sounds by which a page says that a choir sings a line, or one person does. It is found out
 * once, when a file is read (files/singers.ts). In that list they are synthesisers, "Pad 4 (choir)"
 * and "Lead 6 (voice)": no typist takes them for singers, who have 52 to 54 in most files, whether
 * they are one or forty.
 */
export const CHOIR = 91;
export const PERSON = 85;

/**
 * Names, in the order in which they are tried: "bass clarinet" is a clarinet
 * and "violoncello" is no violin, so the longer word is looked for first.
 * English, German, French, Italian and Spanish, and the short forms that stand
 * at the left of a score. Names come here in small letters without accents,
 * with spaces where there were dots and dashes.
 */
const NAMED: readonly (readonly [RegExp, Plays])[] = [
  [/\btimp|pauke|timbal|kettle/, 'kettledrums'],
  // What else is beaten has no keys of its own, and stays with the piano.
  [/drum|perc|schlag|batter|cymbal|becken|triang|tambour|trommel/, null],
  [/harpsi|cembal|clavecin|spinet|virginal/, 'harpsichord'],
  [/piano|klavier|clavier|\bpno\b|\bpf\b|keyboard|flugel\b/, null],
  [/recorder|blockfl|flauto dolce|flute a bec|flauta dulce|flute douce/, 'recorder'],
  [/flute|flote|floete|flaut|\bfl\b|(?<!violino? )piccol|ottavin|travers|fife|whistle/, 'flute'],
  [/obo[ei]|hautbo|hoboe|\bob\b|english horn|englisch ?horn|cor anglais|corno ingles/, 'oboe'],
  [/clarinet|klarinett|\bcl\b|\bklar\b|basset|chalumeau/, 'clarinet'],
  [/bassoon|fagot|basson|\bfg\b|\bbsn\b|\bfag\b|dulcian/, 'bassoon'],
  [/sax/, 'saxophone'],
  [/trombon|posaun|\bpos\b|\btbn\b|\btrb\b|sackbut|euphon|baritone? ?horn|tenor ?horn/, 'trombone'],
  [
    /trumpet|trompet|tromb[ae]\b|\btpt\b|\btrp\b|clarin[oi]\b|cornet|kornett|flugelhorn|bugle/,
    'trumpet',
  ],
  [/tuba|\btba\b|sousaph|bombard|helicon|ophicle/, 'tuba'],
  [/horn|\bcors?\b|corn[oi]\b|\bhn\b|\bhrn\b/, 'horn'],
  [/cello|violoncel|\bvc\b|\bvlc\b|gamb[ae]|continuo/, 'cello'],
  [
    /\b(e|el|electric|fretless|slap|upright|acoustic|jazz|synth|fingered|picked) bass\b|bass ?guitar|bass ?git|guitarra baja|\bbajo\b|bass synth/,
    'pluckedbass',
  ],
  [
    /contrabas|kontrabas|double bass|contrebass|contrabbass|\bcb\b|\bkb\b|violone|string bass/,
    'bass',
  ],
  [/violin|violon|geige|fiddle|\bvln?\b|\bvn\b/, 'violin'],
  [/viola|viole\b|bratsch|\bvla\b|\bva\b/, 'viola'],
  [/string|streich|cordes|\barchi\b|cuerdas/, 'strings'],
  [
    /organ|orgel|orgue|\borg\b|harmonium|accordi?on|akkordeon|harmonica|bandoneon|concertina/,
    'organ',
  ],
  [/harp|harfe|\barpa\b|\bhp\b|koto|zither|dulcimer|psalter|hackbrett|\blyre\b/, 'harp'],
  [
    /guitar|gitarr|chitarr|\bgtr\b|\bgit\b|\blute|laute|\bluth\b|liuto|theorb|vihuela|mandol|banjo|ukulele|bouzouki|sitar/,
    'guitar',
  ],
  [/marimba|balafon|kalimba/, 'marimba'],
  [/vibraph|vibrafon|\bvibes\b/, 'vibraphone'],
  [/xylo|xilo/, 'xylophone'],
  [/glock|celest|\bbells?\b|carillon|campanell|music box/, 'glockenspiel'],
  [/brass|\bblech|cuivres|ottoni/, 'brass'],
  [/\bbass(o|us|e|i|es)?\b|\bb\b/, 'deep'],
  [
    /voice|vocal|voix|stimme|gesang|\bcant[ou]s?\b|\bvoces?\b|\bvoz\b|chant|sopran|mezzo|\balt[ou]?s?\b|contralt|tenor|bariton|baryton|discant|superius|quintus|\bsop\b|\bten\b|choir|chorus|\bchor\b|\bcoro\b|ch[oe]ur|singer|\bsolo\b|melod|\b[sat]\b/,
    'voice',
  ],
];

/** Who belongs to a group that has one sound for all of it. */
const MEMBERS: Partial<Record<string, readonly Instrument[]>> = {
  strings: ['violin', 'viola', 'cello', 'bass'],
  brass: ['trumpet', 'horn', 'trombone', 'tuba'],
};

/** A name as the rules above expect it. */
const plain = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** What a part is, before its size is known. */
export function kindOf(part: PartSays): Plays {
  const { program } = part;
  const numbered =
    program === undefined
      ? null
      : (NUMBERED.find(([from, to]) => program >= from && program <= to)?.[2] ?? null);
  const name = plain(part.name ?? '');
  const named = name ? (NAMED.find(([rule]) => rule.test(name))?.[1] ?? null) : null;
  // The sound of all strings together, or of all brass, says less than the name of one of them.
  if (numbered) return MEMBERS[numbered]?.includes(named as Instrument) ? named : numbered;
  // A number says more than a name, unless it is a piano's: programs write "piano" into every
  // file that says nothing else. Then an instrument's name is believed, but a singer's is not:
  // the lines of a fugue for the keyboard are called soprano and bass, too.
  const isSung = named === 'voice' || named === 'deep';
  return program !== undefined && isSung ? null : named;
}

/** Where the notes of a part lie: the key in their middle (half of them lie above it), the lowest and the highest. */
export interface Span {
  middle: number;
  low: number;
  high: number;
}

const spanAt = (lies: Span | number): Span =>
  typeof lies === 'number' ? { middle: lies, low: lies, high: lies } : lies;

/**
 * Instruments that are built in several sizes, from the highest to the
 * lowest, and the keys that each of them has (60 is middle C). Whoever types
 * a score into a computer often gives all its strings the sound of the
 * violin. A violin has no note below the G under middle C, so a line that
 * goes an octave and a half deeper is the cello's, whatever the file says.
 */
const SIZES: readonly (readonly Instrument[])[] = [
  ['violin', 'viola', 'cello', 'bass'],
  ['trumpet', 'horn', 'trombone', 'tuba'],
  ['oboe', 'bassoon'],
  ['clarinet', 'bassoon'],
];
const COMPASS: Partial<Record<Instrument, readonly [low: number, high: number]>> = {
  violin: [55, 100],
  viola: [48, 88],
  cello: [36, 84],
  bass: [28, 67],
  trumpet: [54, 86],
  horn: [35, 77],
  trombone: [34, 77],
  tuba: [26, 65],
  oboe: [58, 93],
  clarinet: [50, 94],
  bassoon: [34, 76],
};
/** So many keys beyond what it has are let pass: strings can be tuned down, and a file may be a little off. */
const LET_PASS = 2;

/** What each of the singers has. */
const RANGE: Readonly<Record<Singer, readonly [low: number, high: number]>> = {
  soprano: [57, 89],
  alto: [52, 81],
  tenor: [45, 74],
  baritone: [40, 70],
  basso: [36, 67],
};

/** The keys between which somebody with this voice sings. */
export const spanOfVoice = (voice: Singer): [low: number, high: number] => [...RANGE[voice]];

/** By how many keys a part goes beyond what an instrument or a singer has, below and above together. */
function lacks(name: Instrument, { low, high }: Span): number {
  const has = isSinger(name) ? RANGE[name] : COMPASS[name];
  return has ? Math.max(0, has[0] - low) + Math.max(0, high - has[1]) : 0;
}

/** The key in the middle of those that an instrument has, where it is known. */
export function homeOf(name: Instrument | null): number | null {
  const has = name && (isSinger(name) ? RANGE[name] : COMPASS[name]);
  return has ? (has[0] + has[1]) / 2 : null;
}

/** The instrument itself, or the size of it that has the notes of the part where it has not. */
function reaching(name: Instrument, span: Span): Instrument {
  if (lacks(name, span) <= LET_PASS) return name;
  const sizes = SIZES.find((all) => all[0] === name) ?? SIZES.find((all) => all.includes(name));
  if (!sizes) return name;
  const other = sizes.reduce(
    (best, one) => (lacks(one, span) < lacks(best, span) ? one : best),
    name,
  );
  // (For a key or two that it lacks nobody hands the horn's part to a trombone.)
  return lacks(name, span) - lacks(other, span) > LET_PASS ? other : name;
}

/**
 * The instrument that plays a part, or null for the piano. `lies` says where
 * its notes are, or is only the key in their middle.
 */
export function playerOf(part: PartSays, lies: Span | number = 60): Instrument | null {
  const span = spanAt(lies);
  const plays = kindOf(part);
  if (plays === null) return null;
  return reaching(
    GROUPS.includes(plays) ? sized(plays as Group, span.middle) : (plays as Instrument),
    span,
  );
}

/**
 * Which parts of a piece are sung. A part that is only called "bass" is a
 * singer's where others sing beside it, or nobody else is there, and where it
 * lies no deeper than a man sings. Beside a mandolin it is an instrument's.
 */
export function sungAmong(parts: readonly PartSays[], lie: readonly (Span | number)[]): boolean[] {
  const kinds = parts.map(kindOf);
  const isSong = kinds.length === 1 || kinds.includes('voice');
  return kinds.map(
    (kind, p) =>
      kind === 'voice' || (kind === 'deep' && isSong && spanAt(lie[p] ?? 60).middle >= 45),
  );
}

/** What the names of singers begin with, in the order in which they are tried: a "contratenor" is no tenor. */
const SUNG_BY: readonly (readonly [RegExp, Singer])[] = [
  [/mezzo|contr|counter|\balt|\ba\b/, 'alto'],
  [/sopran|\bsop|discant|superius|\bcant|dessus|\bs\b|girl|fille|boy|knabe|konigin/, 'soprano'],
  [/tenor|\bten|taille|\bt\b|monostatos/, 'tenor'],
  [/barit|baryt/, 'baritone'],
  [/bass|\bbas|\bb\b/, 'basso'],
];
const singerCalled = (name = ''): Singer | undefined => {
  // (What stands in brackets says it better: "Altus (tenor)", or a role that is called Altobello.)
  const inside = /\(([^()]+)\)[^()]*$/.exec(name)?.[1];
  const byName = (one: string) => SUNG_BY.find(([rule]) => rule.test(plain(one)))?.[1];
  return (inside ? byName(inside) : undefined) ?? byName(name);
};

/** So many keys that a singer does not have are let pass where a name says who sings. */
const SPARED = 3;
/** Who sings a line that says nothing of it: by where its middle lies, and a tenor by how low it goes. */
const near = ({ middle, low, high }: Span): Singer => {
  if (middle >= 69 || (middle >= 67 && high >= 78)) return 'soprano';
  if (middle >= 59.5) return low >= 55 || middle >= 64 ? 'alto' : 'tenor';
  return middle >= 53 ? 'baritone' : 'basso';
};

/** Whether whoever is called this has the notes of a line. */
export function reaches(name: string, span: Span): boolean {
  const singer = singerCalled(name);
  return !!singer && lacks(singer, span) <= SPARED;
}

/** Which singer sings a line alone: whom its name says, or who has its notes. */
export function singerOf({ name }: PartSays, lies: Span | number): Singer {
  const span = spanAt(lies);
  const said = singerCalled(name);
  const has = (one: Singer) => lacks(one, span) <= SPARED;
  if (said && has(said)) return said;
  // (Where a man is named another man comes in for him, if one of them has the notes.)
  const men = SINGERS.slice(2);
  const other = said && men.includes(said) ? men.find(has) : undefined;
  if (other) return other;
  const likely = near(span);
  return has(likely)
    ? likely
    : SINGERS.reduce((a, b) => (lacks(b, span) < lacks(a, span) ? b : a), likely);
}

/** Pieces in which each plays alone, though there may be two violins, a double bass and horns among them. */
const FEW =
  /quartet|quatuor|quintet|sextet|sextuor|septet|septuor|o[ck]tet|octuor|nonet|\bduet|\bduo\b|trio ?sonat/i;
const MANY = /concert|symphon|sinfon|orchest/i;
/** Names of many who sing together. */
const SEVERAL =
  /cho(ir|rus)|\bchor\b|\bcoro\b|ch[oe]+ur|voices|women|\bmen\b|boys|sopranos|altos|tenors|basses/;
/** Whoever stands in front of an orchestra. */
const ALONE = /\bsol[oi]|princip|concertino/;

/**
 * Who plays each part of a piece. A piece that is one sung line and nothing
 * else is a tune to learn, and stays with the piano: there is nothing beside
 * it from which it would have to stand out. In an orchestra a part for violins
 * is played by a group of them. Where it has more than two, the ones above the
 * last two are for somebody who stands in front.
 */
export function playersOf(
  parts: readonly PartSays[],
  lie: readonly (Span | number)[],
  title = '',
): (Instrument | null)[] {
  const sung = sungAmong(parts, lie);
  if (parts.length === 1 && sung[0] && parts[0]!.program !== PERSON) return [null];
  // Songs that were saved before their page said it: one singer or two, by name, are nobody's choir.
  const lines = new Set(parts.flatMap(({ staff }, p) => (sung[p] ? [staff ?? p] : [])));
  const isAlone = ({ name = '', program }: PartSays) =>
    program === PERSON || (program !== CHOIR && lines.size < 3 && !SEVERAL.test(plain(name)));
  const staves = parts.map(({ staff }, p) => staff ?? p);
  // Two voices on one staff are one player's, and who that is, is seen by the upper one: a violin
  // stays a violin where it plays two notes at once. (The sound of all brass may be a horn's above
  // and a trombone's below.)
  const upper = parts.map((lower, p) => {
    if (!sung[p] && GROUPS.includes(kindOf(lower)!)) return p;
    return parts.findIndex(
      ({ name, program }, q) =>
        staves[q] === staves[p] && name === lower.name && program === lower.program,
    );
  });
  const who = parts.map((_, p) => {
    const first = upper[p]!;
    if (!sung[p]) return playerOf(parts[first]!, lie[first]);
    return isAlone(parts[first]!) ? singerOf(parts[first]!, lie[first] ?? 60) : ('choir' as const);
  });
  if ((FEW.test(title) && !MANY.test(title)) || !isOrchestra(who, staves)) return who;
  const violins = [...new Set(staves.filter((_, p) => who[p] === 'violin'))];
  const above = violins.slice(0, Math.max(0, violins.length - 2));
  return who.map((one, p) =>
    one === 'violin' && !above.includes(staves[p]!) && !ALONE.test(plain(parts[p]!.name ?? ''))
      ? 'violins'
      : one,
  );
}

const WINDS: readonly (Instrument | null)[] = [
  'flute',
  'recorder',
  'oboe',
  'clarinet',
  'bassoon',
  'trumpet',
  'horn',
  'trombone',
  'tuba',
  'kettledrums',
];

/**
 * Whether these players are an orchestra, in which many play each part of the strings: two parts for
 * violins and winds of two kinds, or of one kind and a singer, or two parts for violins and a double
 * bass. (Where all violins stand on one line it takes more winds to tell. A quartet has two violins
 * too, but no bass and no winds.)
 */
export function isOrchestra(
  who: readonly (Instrument | null)[],
  staves: readonly number[] = who.map((_, p) => p),
): boolean {
  const violins = new Set(staves.filter((_, p) => who[p] === 'violin' || who[p] === 'violins'))
    .size;
  const winds = new Set(who.filter((one) => WINDS.includes(one))).size;
  if (violins >= 2)
    return (
      winds >= (who.some((one) => one === 'choir' || isSinger(one)) ? 1 : 2) ||
      who.includes('bass') ||
      who.includes('pluckedbass')
    );
  return violins === 1 && who.includes('viola') && winds >= 3;
}

/** Where a part's notes lie. At middle C where there are none. */
export function spanOf(keys: readonly number[]): Span {
  if (keys.length === 0) return { middle: 60, low: 60, high: 60 };
  const sorted = [...keys].sort((a, b) => a - b);
  return { middle: sorted[sorted.length >> 1]!, low: sorted[0]!, high: sorted.at(-1)! };
}

/** The key in the middle of a part's notes: half of them lie above it. Middle C where there are none. */
export function middleOf(keys: readonly number[]): number {
  if (keys.length === 0) return 60;
  const sorted = [...keys].sort((a, b) => a - b);
  return sorted[sorted.length >> 1]!;
}
