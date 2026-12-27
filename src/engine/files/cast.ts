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
  const { named, isAll } = namedIn(words);
  const leave = parts.map(() => null);
  const families = [...new Set(named.map(({ kind }) => familyOf(kind)))];
  // (What an orchestra beside a soloist is made of, only its file knows.)
  if (named.length === 0 || (!isAll && families.length === 1)) return leave;
  const own = parts.map((part) => kindOf(part));
  const isBeaten = (part: Part) => BEATEN.test(part.name ?? '');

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
  // A list that names a cello and no bass means the cello by the lowest of the strings.
  const kindsNamed = named.map(({ kind }) => kind);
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
    // Where nobody plays what the piece is for, all that plays stands in for it. (A singer has to be
    // played by something else anyway, and what the file takes for that is as good.) Where somebody
    // does, a part that is given to a piano beside him is a piano's.
    const mine = parts.map((part, p) =>
      isThere
        ? isOpen[p]! && part.program === undefined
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
  const back = families.includes('keys') ? parts.map((_, p) => toKeys(p)) : leave;
  function toKeys(p: number): Role | null {
    // A keyboard's lower staff is often called "bass", and no string plays it for that.
    return isOpen[p] && own[p] ? { program: 0 } : null;
  }
  // One part that nobody is named for, and one of the list whom nobody plays: the viola of an
  // orchestra whose typist forgot to say what it is.
  const absent = named.filter(
    ({ kind }) => !own.includes(kind as Plays) && familyOf(kind) !== 'keys',
  );
  if (open === 1 && missing.length === 0 && absent.length === 1 && isAll)
    return rolesFor(absent, isOpen);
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

/** The guitar's lowest string is the E at 40, and nobody writes a piece for it that never goes below its second string. */
const TOO_HIGH = 48;

/**
 * Whether parts for the guitar were typed in as they stand on paper. Its music is written an
 * octave higher than it sounds. Half of those who type it in write the notes that are printed
 * and forget to say so, and then the file sounds an octave too high.
 */
export const isAsPrinted = (words: string, keys: readonly number[]): boolean =>
  /guitar|gitarr|chitarr|\blute|vihuela/i.test(words) &&
  keys.length > 0 &&
  keys.every((key) => key >= TOO_HIGH);
