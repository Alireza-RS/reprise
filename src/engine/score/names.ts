// What a part is called at its switch, above its notes and in the list of parts:
// in plain English. Files call their parts whatever their typists found handy,
// "violinone", "fagotti", "corni_second" or "RHTwo". So every name is taken to
// pieces here and read word by word, and one player has one name all over the app.

import { CALLED, kindOf, soundNamed, type Instrument } from './players';

export interface StaffSays {
  /** What the file calls it, and the sound that it gives it. */
  name?: string;
  program?: number;
  /** Who plays it here. Null is the piano. */
  plays: Instrument | null;
  isSung?: boolean;
  /** Staves with the same number here belong to one player. */
  brace?: number;
  /** What it has been called since its file was read. */
  called?: string;
}

// ---- the words -----------------------------------------------------------------------

/** Instruments: the English word, and how one and several of them are called elsewhere. */
const PLAYED: readonly (readonly [english: string, one: string, many?: string])[] = [
  ['violin', 'violin violino violon violine geige vl vln vn', 'violins violini violons violinen'],
  ['viola', 'viola bratsche vla va altviola', 'violas viole bratschen'],
  ['cello', 'cello violoncello violincello violoncelle vlc vcl vc clo', 'cellos celli violoncelli'],
  [
    'double bass',
    'doublebass contrabasso contrabass kontrabass contrebasse violone cb kb',
    'doublebasses contrabassi contrebasses',
  ],
  ['viola da gamba', 'gamba viol'],
  ["viola d'amore", 'damore'],
  ['basso continuo', 'continuo bc generalbass'],
  ['flute', 'flute flauto flauta flote floete traverso fl', 'flutes flauti floten'],
  ['piccolo', 'piccolo ottavino picc'],
  ['recorder', 'recorder blockflote blockfloete', 'recorders blockfloten'],
  ['oboe', 'oboe hautbois hoboe ob hb', 'oboes oboi oboen'],
  ['English horn', 'englishhorn'],
  [
    'clarinet',
    'clarinet clarinetto clarinette klarinette cl klar',
    'clarinets clarinetti clarinettes klarinetten',
  ],
  ['basset horn', 'bassethorn cornobassetto', 'bassethorns cornibassetto'],
  ['bassoon', 'bassoon fagotto fagott basson bn bsn fg fag', 'bassoons fagotti fagotte bassons'],
  ['contrabassoon', 'contrabassoon contrafagotto kontrafagott contrebasson'],
  ['saxophone', 'saxophone saxofon saxophon sax', 'saxophones'],
  ['horn', 'horn corno cor hn hrn', 'horns corni cors horner'],
  ['trumpet', 'trumpet tromba trompete trompette tpt trp', 'trumpets trombe trompeten trompettes'],
  ['trombone', 'trombone posaune tbn trb', 'trombones tromboni posaunen'],
  ['tuba', 'tuba'],
  ['kettledrums', 'kettledrums timpani pauken timbales timp'],
  ['organ', 'organ organo orgel orgue org'],
  ['harpsichord', 'harpsichord cembalo clavicembalo clavecin cemb'],
  ['piano', 'piano pianoforte fortepiano klavier clavier pno pf'],
  ['harp', 'harp harfe arpa harpe', 'harps'],
  ['guitar', 'guitar guitarra guitare guitarre gitarre chitarra gtr git', 'guitars'],
  ['lute', 'lute laute liuto luth'],
  ['mandolin', 'mandolin mandoline mandolino mand', 'mandolins'],
  ['accordion', 'accordion akkordeon'],
  // What only a sound card has a number for goes by that sound's own name.
  ...[
    ...[
      'shamisen',
      'koto',
      'sitar',
      'banjo',
      'shakuhachi',
      'ocarina',
      'whistle',
      'bagpipe',
      'kalimba',
    ],
    ...[
      'celesta',
      'dulcimer',
      'clavinet',
      'harmonica',
      'fiddle',
      'vibraphone',
      'marimba',
      'xylophone',
    ],
    'glockenspiel',
  ].map((word) => [word, word] as const),
];

/** Singers, and the lines that are named after them. */
const SUNG: readonly (readonly [english: string, words: string])[] = [
  [
    'soprano',
    'soprano sopranos sopran soprane soprani sop dessus cantus superius discantus discant diskant',
  ],
  ['mezzo-soprano', 'mezzo mezzosoprano mezzosopran mezzosopranos'],
  ['alto', 'alto altos alt alti altus contralto'],
  ['countertenor', 'countertenor contratenor hautecontre haute'],
  ['tenor', 'tenor tenors tenore tenori tenoren ten taille'],
  ['baritone', 'baritone bariton baryton baritono'],
  ['bass', 'bass basses basso bassi basse bas bassen bassus'],
  // (In old music the fifth and the sixth part book are called so, whoever sings from them.)
  ['fifth voice', 'quintus quinta quinte quinto'],
  ['sixth voice', 'sextus sexta sesto sesta'],
  ['women', 'women frauen femmes'],
  ['men', 'men manner hommes'],
  ['boys', 'boys knaben'],
  ['girl', 'girl fille'],
  ['choir', 'choir chorus chor coro choeur'],
];
/** Words that only say that somebody sings, or that this is the tune. */
const VOICE =
  'voice voices voix vox voz voce vocal vocals singer gesang singstimme stimme chant canto sang mel melody melodie melodia';

type Side = 'right' | 'left' | 'middle' | 'pedals';
const SIDES: readonly (readonly [Side, string])[] = [
  [
    'right',
    'right rh md rechte rechts droite destra derecha up upper top treble treb trebleclef haut staffu',
  ],
  ['left', 'left lh mg linke links gauche sinistra izquierda down lower bottom bassclef staffl'],
  ['middle', 'mid middle'],
  ['pedals', 'pedal pedals pedale ped feet'],
];

const NUMBERS: readonly string[] = [
  'one 1 i first 1st 1er uno un eins primo prima premier premiere erste pri prim a',
  'two 2 ii second 2nd 2d 2e due dos deux zwei zwo secondo seconda seconde deuxieme zweite sec b',
  'three 3 iii third 3rd tre tres trois drei terzo terza troisieme dritte c',
  'four 4 iv fourth 4th quattro cuatro quatre vier quarto d',
  'five 5 fifth 5th',
  'six 6 sixth 6th',
  'seven 7',
  'eight 8',
];
/** Those who share one keyboard are the first and the second one there, and not its first and second line. */
const PLAYERS = new Set(['pri', 'prim', 'primo', 'sec', 'secondo']);
const SOLO = /^(solo|soli|principale|solista)$/;
/** A staff for the words of one verse, one that shows some bars another way, and one that only helps singers. */
const VERSE = /^(verse|vers|strophe|strofa|strofe)$/;
const OTHERWISE = /^(ossia|cutaway)$/;
const PRACTICE = /^(practice|rehearsal)$/;
/** What a line is called that shows how to sing another one otherwise. */
export const otherwise = (name: string): string => `${name}, another version`;

/** What says nothing about who plays: how a file is made up, what kind of piece it is, and whole families. */
const EMPTY =
  'staff stave part parte track line notes note music hand hands xml new global v p o the of in for and or ou oder text aux clef ' +
  'apart fuga minuet menuet valse waltz sonata adagio andante allegro finale rondo opus op melodystaff ' +
  'strings string brass bells plucked instrument synthesizer tune chords effects ensemble ' +
  'electric grand acoustic upright bright vs only piu facile unnamed';
/** What single letters stand for where somebody sings. */
const LETTERS: Readonly<Record<string, string>> = {
  s: 'soprano',
  a: 'alto',
  t: 'tenor',
  b: 'bass',
};

/** Several words that are one, and names that no dictionary has. */
const TOGETHER: readonly (readonly [RegExp, string])[] = [
  [/\b(cor anglais|corno inglese|english horn|englisch horn)\b/g, 'englishhorn'],
  [/\bcorn[oi] (di )?bassetto\b|\bbasset(t)? ?horn\b/g, 'bassethorn'],
  [/\b(double|string|contra) ?bass(o|i|es)?\b/g, 'doublebass'],
  [/\bviol[ae] da gamba\b/g, 'gamba'],
  [/\bviol[ae] d ?amore\b/g, 'damore'],
  [/\bbasso continuo\b/g, 'continuo'],
  [/\b(flauto dolce|flute a bec|flauto diritto)\b/g, 'recorder'],
  [/\bflauto piccolo\b/g, 'piccolo'],
  [/\bfrench horn\b/g, 'horn'],
  [/\bhaute contre\b/g, 'hautecontre'],
  [/\bmezzo sopran/g, 'mezzosopran'],
  [/\bkettle drums\b/g, 'kettledrums'],
  [/\banother version\b/g, 'ossia'],
  [/\bclef de sol\b|\btreble clef\b/g, 'treble'],
  [/\bclef de fa\b|\bbass clef\b/g, 'bassclef'],
  [/\bsa\b/g, 'soprano alto'],
  [/\btb\b/g, 'tenor bass'],
  // ("vII" is the second violin of one typist and the second voice of another: who plays it is known.)
  [/\bv(iii|ii|iv|i)\b/g, '$1'],
];
const ROLES: Readonly<Record<string, string>> = { konigindernacht: 'Queen of the Night' };

interface Word {
  english: string;
  isMany?: boolean;
}
const listed = <T>(rows: readonly (readonly [words: string | undefined, of: T])[]) =>
  new Map(
    rows.flatMap(([words, of]) => (words ?? '').split(' ').map((word) => [word, of] as const)),
  );

const PLAYED_BY = listed<Word>(
  PLAYED.flatMap(([english, one, many]): [string | undefined, Word][] => [
    [one, { english }],
    [many, { english, isMany: true }],
  ]),
);
const SUNG_BY = listed(SUNG.map(([english, words]) => [words, english] as const));
const SIDE = listed(SIDES.map(([side, words]) => [words, side] as const));
const NUMBER = listed(NUMBERS.map((words, i) => [words, i + 1] as const));
const NOTHING = new Set(`${EMPTY} ${VOICE}`.split(' '));
const isKnown = (word: string): boolean =>
  /^\d+$/.test(word) ||
  SOLO.test(word) ||
  [PLAYED_BY, SUNG_BY, SIDE, NUMBER].some((words) => words.has(word)) ||
  NOTHING.has(word);

/** Takes a word to pieces that was written together, "guitartwo", where all of its pieces are known. */
function apart(word: string): string[] {
  if (isKnown(word)) return [word];
  for (let at = word.length - 1; at >= 2; at -= 1) {
    const [head, tail] = [word.slice(0, at), word.slice(at)];
    // (One letter by itself is only a number behind something else: "violinoA".)
    if (!isKnown(head) || (tail.length === 1 && !/[a-d\d]/.test(tail))) continue;
    const rest = apart(tail);
    if (rest.every(isKnown)) return [head, ...rest];
  }
  return [word];
}

/** The words of a name in small letters without accents: "ViolinI", "corni_second" and "Violon 1" are two each. */
function wordsOf(name: string): string[] {
  const plain = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (ROLES[plain.replaceAll(' ', '')]) return [plain.replaceAll(' ', '')];
  const joined = TOGETHER.reduce((text, [rule, by]) => text.replace(rule, by), plain);
  return joined.split(' ').filter(Boolean).flatMap(apart);
}

// ---- one name --------------------------------------------------------------------------

interface Read {
  played?: Word;
  sung: string[];
  side?: Side;
  number?: number;
  /** Which of several who share a keyboard. */
  player?: number;
  /** The key that a horn is in. */
  tuned?: string;
  isSolo?: boolean;
  isVerse?: boolean;
  isOtherwise?: boolean;
  isPractice?: boolean;
  /** What nobody here knows. */
  strange: string[];
}

function read(name: string, isSung = false): Read {
  const out: Read = { sung: [], strange: [] };
  wordsOf(name).forEach((word, i, all) => {
    const played = PLAYED_BY.get(word);
    const sung = SUNG_BY.get(word) ?? (isSung && i === 0 ? LETTERS[word] : undefined);
    const side = SIDE.get(word);
    const number = NUMBER.get(word) ?? (/^\d+$/.test(word) ? Number(word) : undefined);
    if (SOLO.test(word)) out.isSolo = true;
    else if (VERSE.test(word)) out.isVerse = true;
    else if (OTHERWISE.test(word)) out.isOtherwise = true;
    else if (PRACTICE.test(word)) out.isPractice = true;
    else if (played) out.played ??= played;
    // (Horns "in C" and "in F" are two pairs, and no first, second and third.)
    else if (/^(horn|trumpet)$/.test(out.played?.english ?? '') && /^[a-g]$/.test(word))
      out.tuned = word.toUpperCase();
    else if (all[i - 1] === 'in' && /^[a-g]$/.test(word)) return;
    // ("altobas", the lower one of two.)
    else if (isSung && out.sung.length > 0 && /^(haut|bas)$/.test(word))
      out.number = word === 'haut' ? 1 : 2;
    else if (sung) out.sung.push(sung);
    // ("Prima" is somebody's name for the upper staff too, but not behind another word.)
    else if (side) out.side ??= side;
    else if (number !== undefined) {
      if (i > 0 || !/^[a-d]$/.test(word)) out.number = number;
      if (PLAYERS.has(word)) out.player = number;
    } else if (!NOTHING.has(word)) out.strange.push(word);
  });
  return out;
}

/**
 * Whether a staff only shows something another way: a further verse, some bars for whoever wants
 * them easier or higher, or what helps singers to learn their lines. Nobody plays it to begin with.
 */
export function isAside(name: string): boolean {
  const { isOtherwise, isPractice, isVerse, number = 1 } = read(name.trim(), true);
  return Boolean(isOtherwise || isPractice || (isVerse && number > 1));
}

/** Names of many who sing one line together. */
const MANY =
  /^(choir|chorus|chor|coro|choeur|women|frauen|femmes|men|manner|hommes|boys|knaben|sopranos|soprani|altos|alti|tenors|tenori|tenoren|basses|bassi|bassen)$/;
/** Names of one, though they say no more than how high it is. */
const ONE = /^(girl|fille|boy|knabe)$/;
const SINGS = new Set(VOICE.split(' '));

/** What a name says of whoever sings a line. */
export interface SungAs {
  /** The voices that it names, in small letters: "soprano", or two of them for the upper staff of a hymn. */
  voices: string[];
  /** It is the name of many who sing together: "Women", "Tenors". */
  isMany: boolean;
  /** It is one person's: that of a role, or "solo". */
  isOne: boolean;
  /** It says that somebody sings, or that this is the tune, and no more. */
  isAny: boolean;
}

/** Reads a name as that of a singer. Null where it is an instrument's, or says nothing of anybody who sings. */
export function sungAs(name: string): SungAs | null {
  const { played, sung, isSolo = false, strange } = read(name.trim(), true);
  const words = wordsOf(name);
  const isAny = words.some((word) => SINGS.has(word));
  if (played || (sung.length === 0 && strange.length === 0 && !isSolo && !isAny)) return null;
  const voices = [...new Set(sung)].filter((voice) => !MANY.test(voice));
  const isMany = words.some((word) => MANY.test(word));
  const isRole = strange.length > 0 && !isMany && !isAny;
  return { voices, isMany, isOne: isSolo || isRole || words.some((word) => ONE.test(word)), isAny };
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const small = (words: string) =>
  /^English/.test(words) ? words : words.charAt(0).toLowerCase() + words.slice(1);
const plural = (word: string) => (word.endsWith('s') ? word : `${word}s`);
/** For these the name of a voice in front says how large they are: a tenor trombone. */
const SIZED = /recorder|saxophone|trombone|clarinet|flute|horn|guitar/;
/** Of these a staff is one line, however many sit there. */
const GROUPED = /violin|viola|cello|bass$/;
/** A name that somebody wrote for people to read, and not for a program. */
const isWritten = (name: string) => /^\P{Ll}/u.test(name) && !/\p{Ll}\p{Lu}|_/u.test(name);
const tidy = (name: string) => name.replace(/[\s.:]+$/, '').replace(/\s+/g, ' ');

/** Those whose two staves are the right hand's and the left one's. */
const KEYED: readonly (Instrument | null)[] = [
  null,
  'organ',
  'harpsichord',
  'harp',
  'marimba',
  'vibraphone',
  'xylophone',
  'glockenspiel',
];

interface Named {
  /** What it is called before anybody is counted. */
  word: string;
  hasHands?: boolean;
  isSolo?: boolean;
  side?: Side | undefined;
  number?: number | undefined;
  player?: number | undefined;
  brace?: number | undefined;
  /** Its own name says which of several it is, for people to read. */
  isCounted?: boolean;
  /** Who plays it here, where the app has no recording of the instrument itself. */
  lent?: string | undefined;
}

/** Who it is, whatever its staff is for. */
function whoseOf(
  { name = '', program, plays, isSung = false, brace }: StaffSays,
  said: Read,
): Named {
  const own = name.trim();
  const { sung, side, number, player, tuned, isSolo, strange } = said;
  // Where a name does not say it, the sound may that the file asks for.
  const sounds = (program !== undefined && soundNamed(program)) || '';
  const played = said.played ?? read(sounds).played;
  const isCounted = (said.played !== undefined || sung.length > 0) && isWritten(own);
  const its = { side, number, player, brace, isSolo: isSolo ?? false, isCounted };
  const voices = capital([...new Set(sung)].join(' and '));

  if (isSung) {
    const role = ROLES[strange.join('')];
    if (role) return { word: role, brace };
    if (strange.length > 0 && isWritten(own)) return { word: tidy(own), brace };
    const word = strange.map(capital).join(' ') || voices || 'Voice';
    return { ...its, word: isSolo && word === 'Voice' ? 'Solo voice' : word };
  }

  const sound = plays ? CALLED[plays === 'violins' ? 'violin' : plays] : 'piano';
  const hasHands = KEYED.includes(plays);
  // Somebody's own words stay, where they say more than an instrument and a number.
  if (strange.length > 0 && isWritten(own)) return { word: tidy(own), hasHands, brace };

  const kind = played && kindOf({ name: played.english });
  const isIts =
    plays === null ||
    kind === plays ||
    kind === 'saxophone' ||
    (kind === 'violin' && plays === 'violins') ||
    // (Nobody but the sound card knows the shamisen.)
    (kind === null && !said.played?.english.includes('piano') && played!.english !== 'piano');
  if (played && isIts) {
    const size = sung[0] && SIZED.test(played.english) ? `${sung[0]} ` : '';
    const one = `${size}${played.english}`;
    const many = played.isMany && !GROUPED.test(one) ? plural(one) : one;
    return {
      ...its,
      word: `${capital(many)}${tuned ? ` in ${tuned}` : ''}`,
      lent: plays !== null && one !== sound ? sound : undefined,
      hasHands: hasHands && (plays !== null || played.english === 'piano'),
    };
  }
  // The lines of a fugue for a keyboard are called after singers.
  if (hasHands && voices) return { ...its, word: voices, hasHands: voices === 'Bass' };
  return { ...its, word: capital(sound), hasHands };
}

function nameOf(staff: StaffSays): Named {
  const said = read((staff.name ?? '').trim(), staff.isSung);
  const its = whoseOf(staff, said);
  if (said.isVerse && said.number) return { word: `${its.word}, verse ${said.number}` };
  if (said.isOtherwise) return { word: otherwise(its.word) };
  return said.isPractice ? { ...its, word: `${its.word} for practice` } : its;
}

// ---- all of them ------------------------------------------------------------------------

/**
 * The parts of a page. Voices on one staff that the same player plays are one
 * part: nobody switches off half a hand. (Only what shows some bars another way
 * is one of its own.) `heads` holds the first voice of each, and `lanes` says
 * for every voice which part it belongs to.
 */
export function partsAmong(
  voices: readonly { staff: number; name?: string }[],
  players: readonly (Instrument | null)[],
): { heads: number[]; lanes: number[] } {
  const heads: number[] = [];
  const isOther = voices.map(({ name = '' }) => isAside(name));
  const lanes = voices.map(({ staff }, v) => {
    const lane = heads.findIndex(
      (head) =>
        voices[head]!.staff === staff &&
        players[head] === players[v] &&
        isOther[head] === isOther[v],
    );
    return lane >= 0 ? lane : heads.push(v) - 1;
  });
  return { heads, lanes };
}

/** The places at which the same thing stands, for each thing. */
function placesOf<T>(all: readonly T[]): Map<T, number[]> {
  const out = new Map<T, number[]>();
  all.forEach((one, i) => out.set(one, [...(out.get(one) ?? []), i]));
  return out;
}

/** What each of several staves of one keyboard is: a hand's, the feet's, or one of many. */
function handsOf(staves: readonly Named[], word: string): string[] {
  const count = staves.length;
  const sides = staves.map(({ side }) => side);
  const usual: readonly Side[] =
    count === 3 && word === 'Organ' ? ['right', 'left', 'pedals'] : ['right', 'left'];
  if (count === 1 && !sides[0]) return [''];
  const its = sides.every(Boolean) ? sides : count === usual.length ? usual : null;
  if (!its) return staves.map((_, i) => `, staff ${i + 1}`);
  const places = placesOf(its);
  return its.map((side, i) => {
    const same = places.get(side)!;
    const which = same.length > 1 ? ` ${same.indexOf(i) + 1}` : '';
    if (side === 'middle') return `, middle staff${which}`;
    return `, ${side === 'pedals' ? 'pedals' : `${side} hand`}${which}`;
  });
}

/**
 * Whose staves of one keyboard belong together: those of two who share it, or
 * of two keyboards. Else all of them are one player's, however many there are.
 */
function ownersOf(staves: readonly Named[]): number[] {
  if (staves.some(({ player }) => player)) return staves.map(({ player }) => player ?? 0);
  const braces = [...placesOf(staves.map(({ brace }) => brace))];
  const arePairs = braces.every(([brace, places]) => brace !== undefined && places.length === 2);
  return staves.map(({ brace }) => (arePairs ? brace! : 0));
}

/** Those who play one note at a time: what stands on two staves of theirs is played by two. */
const BLOWN: readonly (Instrument | null)[] = [
  'flute',
  'recorder',
  'oboe',
  'clarinet',
  'bassoon',
  'horn',
  'trumpet',
  'trombone',
  'tuba',
];

/** What the part on each staff is called, whoever may lend an instrument to it. No two have the same name. */
export function calledIn(staves: readonly StaffSays[]): string[] {
  const named = staves.map(nameOf);
  const isGroup = staves.some(({ plays }) => plays === 'violins');
  // Where a keyboard has a "treble", its "bass" is the other staff, and no singer's line.
  const treble = named.find(({ side, hasHands }) => hasHands && side === 'right');
  for (const one of named)
    if (one.hasHands && one.word === 'Bass')
      Object.assign(one, treble ? { word: treble.word, side: 'left' } : { hasHands: false });
  // Whoever plays alone in front of others of the kind is called so.
  const isAlone = named.map(
    ({ isSolo }, i) => isSolo || (isGroup && staves[i]!.plays === 'violin'),
  );
  // The lines of one choir are its voices.
  const isChoir = named.filter(({ word }) => word === 'Choir').length > 1;
  for (const one of named) if (isChoir && one.word === 'Choir') one.word = 'Voice';
  const words = named.map(({ word }, i) =>
    isAlone[i] && named.some((other, at) => other.word === word && !isAlone[at])
      ? `Solo ${small(word)}`
      : word,
  );

  const out = [...words];
  for (const [word, places] of placesOf(words)) {
    const its = places.map((i) => named[i]!);
    const [first, second] = its;
    if (first!.hasHands) {
      const each = [...placesOf(ownersOf(its)).values()];
      each.forEach((mine, k) => {
        const hands = handsOf(
          mine.map((at) => its[at]!),
          word,
        );
        const which = each.length > 1 ? ` ${k + 1}` : '';
        mine.forEach((at, i) => (out[places[at]!] = `${word}${which}${hands[i]}`));
      });
      continue;
    }
    const isBraced =
      places.length === 2 && first!.brace !== undefined && first!.brace === second!.brace;
    // Four who sing from two staves, as in a hymn book.
    if (isBraced && staves[places[0]!]!.isSung) {
      places.forEach((i, k) => (out[i] = k === 0 ? 'Upper voices' : 'Lower voices'));
      continue;
    }
    // One player whose notes reach so far that they were set on two staves.
    const isOne = isBraced && !isGroup && !BLOWN.includes(staves[places[0]!]!.plays);
    const numbers = its.map(({ number }) => number);
    const areSaid = numbers.every(Boolean) && new Set(numbers).size === numbers.length;
    places.forEach((i, k) => {
      if (isOne) out[i] = `${word}, ${k === 0 ? 'upper' : 'lower'} staff`;
      else if (places.length > 1) out[i] = `${word} ${areSaid ? numbers[k] : k + 1}`;
      else if (areSaid && first!.isCounted) out[i] = `${word} ${numbers[0]}`;
    });
  }
  return out;
}

/** Which of the staves of somebody it is. (In brackets behind that stands which instrument is lent to them.) */
const SIDED =
  /, (?:(?:right|left) hand|pedals|(?:middle|upper|lower) staff|staff \d+)(?: \d+)?(?=$| \()/;

/**
 * Who plays each part, by what the parts are called: both hands of a pianist are one player's. So are the
 * lines of a fugue on one keyboard, though they are called after singers.
 */
export function ownersIn(names: readonly string[], cast: readonly (Instrument | null)[]): string[] {
  const isLine = names.map(
    (name, i) => KEYED.includes(cast[i]!) && (sungAs(name)?.voices.length ?? 0) > 0,
  );
  return names.map((name, i) => {
    const who = cast[i]!;
    const isOne = cast.some((one, at) => one === who && isLine[at]);
    return isOne ? capital(who ? CALLED[who] : 'piano') : name.replace(SIDED, '');
  });
}

/**
 * What the part on each staff is called, and in brackets which instrument
 * plays it for one that the app does not have. The names were given when the
 * file was read, with everybody there and in the order of its staves: "Violin
 * 2" stays that also on a page that begins with it.
 */
export function namesOfStaves(staves: readonly StaffSays[]): string[] {
  const given = staves.flatMap(({ called }) => called || []);
  const isSettled = new Set(given).size === staves.length;
  const names = isSettled ? given : calledIn(staves);
  return names.map((name, i) => {
    const { lent } = nameOf(staves[i]!);
    return lent ? `${name} (${lent})` : name;
  });
}
