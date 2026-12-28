// Who plays each part of a piece from a library. Whoever types in old music
// often lets the computer play all of it with the sound of a piano, or an organ
// piece with a flute and a tuba, and the file then says so. The library's list
// says beside the title what the piece is for: "2 Guitars", "Voice (SATB)",
// "Flute and Harpsichord". That is what the page promises, so it is believed
// rather than the file wherever the two do not agree.

import { kindOf, type PartSays, type Plays } from '../score/players';

/** What a part becomes: its name, where the library knows a better one, and the number of its sound. */
export interface Role {
  name?: string;
  program: number;
}

/** A keyboard is no instrument of the lists in players.ts where it is a piano. Here it has to be told from "not known". */
type Kind = Exclude<Plays, null> | 'piano';

/** Somebody whom a library names. */
interface Named {
  says: string;
  kind: Kind;
}

/** For each kind of player a sound that stands for it in General MIDI's list, counted from 0. */
const SOUND: Partial<Record<Kind, number>> = {
  piano: 0,
  harpsichord: 6,
  organ: 19,
  guitar: 24,
  violin: 40,
  viola: 41,
  cello: 42,
  bass: 43,
  deep: 42,
  strings: 48,
  harp: 46,
  voice: 52,
  trumpet: 56,
  trombone: 57,
  tuba: 58,
  horn: 60,
  brass: 61,
  saxophone: 65,
  oboe: 68,
  bassoon: 70,
  clarinet: 71,
  flute: 73,
  recorder: 74,
};

const FAMILY: Partial<Record<Kind, string>> = {
  piano: 'keys',
  harpsichord: 'keys',
  organ: 'keys',
  violin: 'strings',
  viola: 'strings',
  cello: 'strings',
  bass: 'strings',
  deep: 'strings',
  strings: 'strings',
  flute: 'flute',
  recorder: 'flute',
};
const familyOf = (kind: Kind): string => FAMILY[kind] ?? kind;

const KEYBOARD =
  /piano|clavier|harpsi|organ|orgue|orgel|keyboard|cembalo|klavier|virginal|clavichord|clavecin|spinet|harmonium/i;
/** What is beaten: such a part is not for anybody else to play. */
const BEATEN = /drum|perc|cymbal|triang|tambour|timp|pauke|kettle|bell|glock/i;
const NUMBERS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const TOGETHER: readonly (readonly [RegExp, number])[] = [
  [/\bdu(et|o)\b/i, 2],
  [/\btrio\b/i, 3],
  [/\bquartet\b/i, 4],
];
/** The letters by which singers are named: SATB, SSAA. */
const SINGERS: Readonly<Record<string, string>> = {
  S: 'Soprano',
  A: 'Alto',
  T: 'Tenor',
  B: 'Bass',
};

/** "2" and "two", "duet": how many of them there are. */
function countIn(number: string, rest: string): number {
  const at = NUMBERS.indexOf(number.toLowerCase());
  return (
    Number(number) || (at >= 0 ? at + 2 : (TOGETHER.find(([word]) => word.test(rest))?.[1] ?? 1))
  );
}

/**
 * Who a library says plays in a piece, one by one: "2 Mandolins and Bass" are two mandolins and a
 * bass. `isAll` is false where it names somebody besides who is not known here, such as an orchestra.
 */
export function namedIn(words: string): { named: Named[]; isAll: boolean } {
  const out: Named[] = [];
  let isAll = true;
  const list = words
    .replace(/['’]s\b/g, 's')
    // "Ensemble: ..." is a heading, and what may be taken instead of something is not needed.
    .replace(/\b(string )?(ensemble|orchestra)\s*:/gi, '')
    .replace(/\(or [^)]*\)/gi, '')
    .replace(/\bor\b[^,&/]*?(?=,|&|\/|\band\b|$)/gi, '')
    // S.S.A.A.
    .replace(/\b([SATB])\.(?=[SATB]\b)/g, '$1');
  const items = list.split(/,|&|\/|\band\b|\bwith\b/i);
  const hasLetters = items.some((item) => /\b[SATB]{2,8}\b/.test(item));
  for (const item of items) {
    const singers = /\b[SATB]{2,8}\b/.exec(item)?.[0];
    if (singers) {
      for (const letter of singers) out.push({ says: SINGERS[letter]!, kind: 'voice' });
      continue;
    }
    const [, count = '', rest = ''] =
      /^\W*(\d+|two|three|four|five|six|seven|eight)?\s*(.*)$/i.exec(item) ?? [];
    const name = rest
      .replace(/^(transcribed|arranged) for\s+|^(classical|solo|optional)\s+/i, '')
      .replace(/[^\p{L}\s'’].*$/u, '')
      .replace(/\b(duet|duo|trio|quartet|solo)\b/gi, '')
      .trim();
    if (!name) continue;
    const kind = KEYBOARD.test(name) ? keyboardIn(name) : kindOf({ name });
    // "Voice, (SATB)" are the four and nobody else.
    if (kind === 'voice' && hasLetters) continue;
    if (!kind || SOUND[kind] === undefined) {
      isAll = false;
      continue;
    }
    // A piano for two players is still one piano.
    const each = familyOf(kind) === 'keys' ? 1 : countIn(count, rest);
    const says = each > 1 ? name.replace(/s$/, '') : name;
    for (let i = 0; i < each; i += 1) out.push({ says: capital(says), kind });
  }
  return { named: out, isAll };
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** A clavichord and a clavier are any keyboard of their time: the piano stands for them. */
const keyboardIn = (name: string): Kind =>
  /harpsi|cembalo|clavecin|spinet|virginal/i.test(name)
    ? 'harpsichord'
    : /organ|orgue|orgel|harmonium/i.test(name)
      ? 'organ'
      : 'piano';

export interface Part extends PartSays {
  /** One note at a time: what a voice sings, or a flute plays. */
  isLine: boolean;
}

/**
 * Goes through the parts of a file with what its library says of the piece. Gives back for each
 * part what it is, or null where the file is right about it or nobody knows better.
 */
export function castBy(words: string, parts: readonly Part[]): (Role | null)[] {
  const list = namedIn(words);
  const own = parts.map((part) => kindOf(part));
  // A part that is called after the keyboard which the list names, and has no sound: "organRightVoice".
  const known = parts.map(({ name = '', program }): Role | null => {
    const kind = program === undefined && KEYBOARD.test(name) ? keyboardIn(name) : null;
    return kind && list.named.some((one) => one.kind === kind) ? { program: SOUND[kind]! } : null;
  });
  for (const find of [singersAmong, strangerAmong])
    find(words, list, parts, own).forEach((role, p) => {
      if (!role) return;
      known[p] = role;
      own[p] = kindOf({ program: role.program });
    });
  return playersAmong(words, list, parts, own).map((role, p) => known[p] ?? role);
}

type List = ReturnType<typeof namedIn>;
const SINGLE: ReadonlySet<Kind> = new Set([
  'violin',
  'viola',
  'cello',
  'flute',
  'guitar',
  'recorder',
]);
const isBeaten = (part: Part) => BEATEN.test(part.name ?? '');

const CHOIR = /\bchoir|chorus|ch[oœ]e?ur|\bcoro\b|\bchor\b/i;
/** Whoever plays along with singers, and does not stand in for one of them. */
const ALONG: ReadonlySet<string> = new Set(['keys', 'guitar', 'harp', 'pluckedbass']);

/**
 * Which parts are sung, where a library names singers. Whoever types in a song or a piece for a
 * choir often gives its lines to oboes or flutes, for the voices of old sound cards were not nice
 * to hear. This app has a choir.
 */
function singersAmong(
  words: string,
  { named, isAll }: List,
  parts: readonly Part[],
  own: readonly Plays[],
): (Role | null)[] {
  const nobody = parts.map(() => null);
  const singers = named.filter(({ kind }) => kind === 'voice');
  const others = new Set(named.flatMap(({ kind }) => (kind === 'voice' ? [] : [familyOf(kind)])));
  const isAlone = others.size === 0 && isAll;
  if (singers.length === 0) return nobody;
  const goesAlong = (p: number) =>
    KEYBOARD.test(parts[p]!.name ?? '') || (own[p] !== null && ALONG.has(familyOf(own[p]!)));
  // "Voice" is all that some lists say of a song for four men.
  const called = parts.map(({ name }) => (name ? kindOf({ name }) : null));
  const areCalled = called.filter((name) => name === 'voice').length > 1;
  const isSong =
    isAlone &&
    (areCalled ||
      (parts.length > 2 && parts.every(({ isLine }, p) => isLine && own[p] && !goesAlong(p))));
  const isChoir = CHOIR.test(words);
  // Either the list has nobody else, or they are all those for whom the list has nobody else, or
  // the parts are called after the singers.
  const isElse = (p: number) => {
    const plays = own[p] ? familyOf(own[p]) : null;
    return plays === 'voice' || (plays !== null && !goesAlong(p) && !others.has(plays));
  };
  // One singer's line is the part that is called after one, whatever sound it was given, or else
  // that of the one player who is not on the list.
  if (singers.length === 1 && !isChoir && !isSong) {
    const areSung = parts.flatMap((_, p) => (called[p] === 'voice' ? [p] : []));
    const strangers = parts.flatMap((part, p) => (isElse(p) && !isBeaten(part) ? [p] : []));
    const [one, ...more] = areSung.length > 0 ? areSung : strangers;
    if (one === undefined || more.length > 0 || parts.length === 1 || own[one] === 'voice')
      return nobody;
    if (areSung.length === 0 && !parts[one]!.isLine) return nobody;
    const { name = '' } = parts[one]!;
    const hasName =
      areSung.length === 0 && name !== '' && !ONLY_WHERE.test(name) && !SAYS_WHO.test(name);
    return parts.map((_, p) =>
      p === one ? { program: SOUND.voice!, ...(hasName ? {} : { name: 'Voice' }) } : null,
    );
  }
  const isThem = isAll && parts.filter((_, p) => isElse(p)).length === singers.length;
  const isCalled = !isAlone && !isThem && areCalled;
  const isMine = parts.map((part, p) => {
    const name = part.name ?? '';
    if (isBeaten(part)) return false;
    if (isAlone) return !SAYS_WHO.test(name) && !KEYBOARD.test(name);
    if (!isCalled) return isElse(p);
    const isString = own[p] !== null && familyOf(own[p]!) === 'strings' && others.has('strings');
    return called[p] === 'voice' || (called[p] === 'deep' && !isString);
  });
  const mine = isMine.filter(Boolean).length;
  const isMany = isChoir || singers.length > 2;
  if (
    !isAlone &&
    !isCalled &&
    (!isAll || (mine > singers.length && !isChoir) || (mine < 2 && !isMany))
  )
    return nobody;
  const isEach = mine === singers.length && mine > 1;
  const roles: (Role | null)[] = isEach
    ? rolesFor(singers, isMine)
    : isMine.map((it) => (it ? { program: SOUND.voice! } : null));
  return roles.map((role, p) => {
    if (!role) return null;
    const name = parts[p]!.name ?? '';
    // A name of its own says more than the list, which does not know who is on which staff. But
    // "S2" and "Tr" do not.
    if (name && !ONLY_WHERE.test(name) && !(isEach && name.length < 4))
      return own[p] === 'voice' ? null : { program: role.program };
    return { name: 'Voice', ...role };
  });
}

/** The name of a part that says which instrument it is for. */
const SAYS_WHO = /guitar|violin|viola|cello|flute|oboe|clarinet|recorder|trumpet|horn\b/i;
/** The name of a part that says no more than where it stands. */
const ONLY_WHERE = /^\W*(upper|lower|up|down|top|treble?|bottom|right|left|rh|lh|hi|lo)\W*$/i;

/** What a list calls several instruments at once. */
const WIDE: ReadonlySet<string> = new Set(['deep', 'strings', 'brass']);

/**
 * One part whom the list does not name, and one of the list whom nobody plays: that is who it is.
 * The trumpet of a dance was typed in as a flute, and one of three violins as a viola.
 */
function strangerAmong(
  words: string,
  { named }: List,
  parts: readonly Part[],
  own: readonly Plays[],
): (Role | null)[] {
  const kinds = named.map(({ kind }) => kind);
  const nobody = parts.map(() => null);
  const isSmall = parts.length <= 6 && !/orchestra|ensemble/i.test(words);
  // (It may stand in for a singer.)
  if (!isSmall || (kinds.includes('voice') && !own.includes('voice'))) return nobody;
  const isKeys = (plays: Kind) => familyOf(plays) === 'keys';
  const isNamed = (plays: Kind) =>
    kinds.some((kind) => (WIDE.has(kind) ? familyOf(kind) === familyOf(plays) : kind === plays));
  const strangers = own.flatMap((plays, p) =>
    plays && !isKeys(plays as Kind) && !isNamed(plays as Kind) ? [p] : [],
  );
  const count = (some: readonly unknown[], one: Kind) => some.filter((kind) => kind === one).length;
  const lost = [...new Set(kinds)].filter(
    (kind) =>
      kind !== 'voice' &&
      !isKeys(kind) &&
      !WIDE.has(kind) &&
      !(kind === 'cello' && /continuo/i.test(words)) &&
      count(kinds, kind) > count(own, kind),
  );
  if (strangers.length !== 1 || lost.length !== 1) return nobody;
  return parts.map((_, p) => (p === strangers[0] ? { program: SOUND[lost[0]!]! } : null));
}

function playersAmong(
  words: string,
  { named, isAll }: List,
  parts: readonly Part[],
  own: readonly Plays[],
): (Role | null)[] {
  const leave = parts.map(() => null);
  const families = [...new Set(named.map(({ kind }) => familyOf(kind)))];
  // (What an orchestra beside a soloist is made of, only its file knows.)
  if (named.length === 0 || (!isAll && families.length === 1)) return leave;

  // Where the list names everybody, one by one, and no keyboard, a part that the file gives to a
  // harpsichord or an organ is played by whoever stands in its place in the list: the strings of a
  // concerto that somebody typed in as four harpsichords.
  const isListed =
    isAll &&
    named.length === parts.length &&
    !families.includes('keys') &&
    !families.includes('voice') &&
    !/continuo/i.test(words);
  if (isListed && own.some((plays) => plays && familyOf(plays) === 'keys'))
    return parts.map((_, p) => {
      const { says, kind } = named[p]!;
      return own[p] && familyOf(own[p]) === 'keys' ? { name: says, program: SOUND[kind]! } : null;
    });
  const kindsNamed = named.map(({ kind }) => kind);
  // A list that names a cello and no bass means the cello by the lowest of the strings.
  const hasCello = kindsNamed.includes('cello');
  if (hasCello && own.includes('bass') && !own.includes('cello') && !/bass|continuo/i.test(words))
    return parts.map((_, p) => (own[p] === 'bass' ? { program: SOUND.cello! } : null));

  if (families.length === 1 && families[0] === 'keys') {
    // Which keyboard the file means is believed where the list names it, or any.
    const kinds = named.map(({ kind }) => kind);
    const usual = kinds.includes('piano') ? 'piano' : kinds[0]!;
    const isAny = /clav|klav|keyboard/i.test(words);
    return parts.map((_, p) => {
      const plays = own[p] ?? 'piano';
      if (kinds.includes(plays) || (isAny && familyOf(plays) === 'keys')) return null;
      return { program: SOUND[usual]! };
    });
  }

  const hasBass = families.includes('strings') || named.some(({ says }) => /^bass/i.test(says));
  /** Parts that the file leaves to the piano, or whose name says no more than how high they lie. */
  const isOpen = parts.map((part, p) => {
    if (isBeaten(part)) return false;
    const plays = own[p]!;
    if (!plays) return !(families.includes('keys') && KEYBOARD.test(part.name ?? ''));
    if (part.program !== undefined) return false;
    return (plays === 'deep' && !hasBass) || (plays === 'voice' && !families.includes('voice'));
  });

  if (families.length === 1) {
    const [family] = families;
    const isThere = own.some((plays) => plays && familyOf(plays) === family);
    // A piece for a violin alone is played by that alone: its second voice is no viola's.
    const [only] = kindsNamed;
    const isOnly =
      SINGLE.has(only!) && kindsNamed.every((kind) => kind === only) && own.includes(only as Plays);
    // Where nobody plays what the piece is for, all that plays stands in for it. (A singer has to be
    // played by something else anyway, and what the file takes for that is as good.) Where somebody
    // does, a part that is given to a piano beside him is a piano's.
    const mine = parts.map((part, p) =>
      isThere
        ? (isOpen[p]! && part.program === undefined) ||
          (isOnly && own[p] !== null && own[p] !== only && !isBeaten(part))
        : isOpen[p]! || (family !== 'voice' && !isBeaten(part)),
    );
    return rolesFor(named, mine);
  }

  // Several kinds: whom the list names and no part plays yet is among the parts that are open.
  const played = parts.flatMap((_, p) => (!isOpen[p] && own[p] ? [familyOf(own[p])] : []));
  const unnamed = played.filter((family) => !families.includes(family)).length;
  const missing = named.filter(
    ({ kind }) => familyOf(kind) !== 'keys' && !played.includes(familyOf(kind)),
  );
  const open = isOpen.filter(Boolean).length;
  // Which keyboard, if the list names one and no other. (A piano stands for any of them.)
  const boards = new Set(named.flatMap(({ kind }) => (familyOf(kind) === 'keys' ? [kind] : [])));
  const board = boards.size === 1 ? SOUND[[...boards][0]!]! : 0;
  const hasBoard = own.some((plays) => !plays || boards.has(plays as Kind));
  const isNobodys = (p: number) => own[p] !== null && !families.includes(familyOf(own[p]!));
  const isOther = (p: number) =>
    isNobodys(p) ||
    (own[p] !== null && familyOf(own[p]!) === 'keys' && !boards.has(own[p] as Kind));
  // (Whoever stands in for a singer stays.)
  const stands =
    played.includes('voice') || !families.includes('voice')
      ? -1
      : parts.findIndex((_, p) => isOther(p));
  const back = families.includes('keys') ? parts.map((_, p) => toKeys(p)) : leave;
  function toKeys(p: number): Role | null {
    // A keyboard's lower staff is often called "bass", and no string plays it for that.
    if (isOpen[p] && own[p]) return { program: board };
    if (!own[p] && !isBeaten(parts[p]!)) return board === 0 ? null : { program: board };
    // Where nobody has the keyboard that the list names, whoever it does not name stands in for it.
    return !hasBoard && isNobodys(p) && p !== stands ? { program: board } : null;
  }
  // One part that nobody is named for, and somebody of the list whom nobody plays: the viola of an
  // orchestra whose typist forgot to say what it is. (Of a cello and a bass, the cello.)
  const absent = named.filter(
    ({ kind }) => !own.includes(kind as Plays) && familyOf(kind) !== 'keys',
  );
  const areLow = absent.every(({ kind }) => ['cello', 'bass', 'deep'].includes(kind));
  if (open === 1 && missing.length === 0 && isAll && (absent.length === 1 || (areLow && absent[0])))
    return rolesFor([absent.find(({ kind }) => kind === 'cello') ?? absent[0]!], isOpen);
  if (missing.length === 0 || open === 0 || unnamed >= missing.length) return back;
  const kinds = new Set(missing.map(({ kind }) => familyOf(kind)));
  if (families.includes('keys')) {
    // Singers and players stand above the keyboard, one line for each. (Where no part is called a
    // keyboard's and there are no more parts than that, one of them is the keyboard's.)
    const hasKeys = parts.some(({ name }, p) => !isOpen[p] && KEYBOARD.test(name ?? ''));
    if (open <= missing.length && !hasKeys) return back;
    const first = parts.flatMap((_, p) => (isOpen[p] ? [p] : [])).slice(0, missing.length);
    if (!first.every((p) => parts[p]!.isLine)) return back;
    const roles = rolesFor(
      missing,
      parts.map((_, p) => first.includes(p)),
    );
    return roles.map((role, p) => role ?? back[p]!);
  }
  if (kinds.size === 1) return rolesFor(missing, isOpen);
  return open <= missing.length ? rolesFor(missing, isOpen) : leave;
}

/** Gives the named ones to the parts, from the top down. Where there are more parts than names, all are called alike. */
function rolesFor(named: readonly Named[], isMine: readonly boolean[]): (Role | null)[] {
  const count = isMine.filter(Boolean).length;
  const list =
    count <= named.length && new Set(named.map(({ says }) => says)).size > 1
      ? named
      : isMine.map(() => named[0]!);
  const picked = list.slice(0, count);
  let next = 0;
  return isMine.map((mine) => {
    if (!mine) return null;
    const at = next;
    next += 1;
    const { says, kind } = picked[at]!;
    const alike = picked.flatMap((one, i) => (one.says === says ? [i] : []));
    // (Two staves of one guitar are not two guitars.)
    const isOneOfMany = named.length > 1 && alike.length > 1;
    return {
      name: isOneOfMany ? `${says} ${alike.indexOf(at) + 1}` : says,
      program: SOUND[kind]!,
    };
  });
}

/** The guitar's outer strings, the E at 40 and the E at 64, as they are printed: an octave higher. */
const [LOWEST, HIGHEST] = [40 + 12, 64 + 12];

/**
 * Whether parts for the guitar were typed in as they stand on paper. Its music is written an
 * octave higher than it sounds. Half of those who type it in write the notes that are printed
 * and forget to say so, and then the file sounds an octave too high.
 */
export function isAsPrinted(words: string, keys: readonly number[]): boolean {
  if (keys.length === 0 || !/guitar|gitarr|chitarr|\blute|vihuela/i.test(words)) return false;
  // Often the lowest string is let down to D. Then the highest one has to speak for the octave.
  const isHigh = keys.some((key) => key >= HIGHEST);
  return keys.every((key) => key >= (isHigh ? LOWEST - 2 : LOWEST));
}
