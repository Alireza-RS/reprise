// Who sings, and whether that is one person or a choir. No kind of file says it.
// Whoever types in a song writes the words under a line and gives the line to an
// oboe, for the voices of old sound cards were not nice to hear. Somebody else
// calls the four lines of a choir "voice", and a soloist's line "choir". So all
// that is known of a page is taken together here, once, when its file is read:
// the words under the notes, the names and the sounds of the parts, how many
// lines are sung, and what the library says beside the title. From then on the
// page says it by itself, with one of two sounds.

import { isAside, otherwise, sungAs, type SungAs } from '../score/names';
import { CHOIR, kindOf, PERSON, reaches, singerOf, spanOf, type Span } from '../score/players';
import { heard } from '../score/pen';
import type { Sheet, SheetBar, SheetEvent, SheetVoice } from '../score/sheet';
import { namedIn } from './cast';
import type { FileSong, Part } from './filesong';

/** What stands on one staff under one name: a voice, or two that share the staff. */
interface Line {
  /** As places in the sheet, the upper one first. */
  voices: number[];
  name: string;
  program?: number;
  /** What its name says of a singer. */
  says: SungAs | null;
  /** There are words under more than a few of its notes. */
  hasWords: boolean;
  /** So many sing from it at once, for most of the time. */
  count: number;
  /** Those of its voices that go on through the piece, and do not only show here and there another way to sing. */
  real: number[];
  /** The others, where they have notes only while those have some, too. */
  asides: number[];
  /** Two notes stand on one stem where they do. */
  hasChords: boolean;
  span: Span;
  /** All its notes, and when each begins, in quarter notes. */
  notes: { at: number; bar: number; midi: number }[];
}

/** Two lines are the same tune where so many of the notes that they begin together are the same ones. */
const SAME = 0.9;
/** So large a part of its notes has words under it where a line is sung. (In an aria a syllable may go over many notes.) */
const ENOUGH = 0.25;

function linesOf(sheet: Sheet): Line[] {
  const keys: Line['notes'][] = sheet.voices.map(() => []);
  for (const { at, midi, place } of heard(sheet, 0))
    keys[place.voice]?.push(...midi.map((one) => ({ at, bar: place.bar, midi: one })));
  const tells = sheet.voices.map((_, v) => {
    const events = sheet.bars.flatMap((bar) => bar.voices[v] ?? []);
    const sizes = events.flatMap(({ pitches }) => pitches.length || []).sort((a, b) => a - b);
    return {
      notes: sizes.length,
      size: sizes[sizes.length >> 1] ?? 0,
      words: events.filter(({ word }) => word).length,
    };
  });
  const lines: Line[] = [];
  sheet.voices.forEach(({ staff, name = '', program }, v) => {
    const own = lines.find(({ voices: [first], ...line }) => {
      const other = sheet.voices[first!]!;
      return other.staff === staff && line.name === name && line.program === program;
    });
    if (own) own.voices.push(v);
    else
      lines.push({
        ...{ voices: [v], name, says: sungAs(name), real: [], asides: [], span: spanOf([]) },
        ...{ hasWords: false, count: 1, hasChords: false, notes: [] },
        ...(program === undefined ? {} : { program }),
      });
  });
  for (const line of lines) {
    const most = Math.max(...line.voices.map((v) => tells[v]!.notes));
    const words = line.voices.reduce((sum, v) => sum + tells[v]!.words, 0);
    line.real = line.voices.filter((v) => tells[v]!.notes > 0 && tells[v]!.notes * 2 >= most);
    const bars = new Set(line.real.flatMap((v) => keys[v]!.map(({ bar }) => bar)));
    line.asides = line.voices.filter(
      (v) =>
        !line.real.includes(v) &&
        keys[v]!.filter(({ bar }) => bars.has(bar)).length >= SAME * keys[v]!.length,
    );
    line.hasWords = most > 0 && words >= ENOUGH * most;
    line.count = Math.max(
      line.real.reduce((sum, v) => sum + tells[v]!.size, 0),
      line.says?.voices.length ?? 0,
    );
    line.hasChords = line.real.some((v) => tells[v]!.size > 1);
    line.notes = line.voices.flatMap((v) => keys[v]!);
    line.span = spanOf(line.notes.map(({ midi }) => midi));
  }
  return lines;
}

// ---- what a library says ------------------------------------------------------------

const LETTERS: Readonly<Record<string, string>> = {
  S: 'Soprano',
  A: 'Alto',
  T: 'Tenor',
  B: 'Bass',
};
const VOICES: readonly (readonly [RegExp, string])[] = [
  [/^mezzo/i, 'Mezzo-soprano'],
  [/^sopran/i, 'Soprano'],
  [/^(contr)?alt/i, 'Alto'],
  [/^tenor/i, 'Tenor'],
  [/^bar[iy]t/i, 'Baritone'],
  [/^bass/i, 'Bass'],
];
/** Instruments with a voice in their name, for their size, and an orchestra's list. */
const NOT_SUNG =
  /\b(alto|tenor|bass|soprano|baritone) (sax\w*|trombon\w*|clarinet\w*|(french )?horns?|recorders?|guitars?)|\bdouble ?bass(es)?\b|\bbass[eo]? continu\w*|\borchestra:.*?(?=\bvoice|$)/gi;
const SAID =
  /(\d|\btwo|\bthree)?\s*\b(?:([SATB]{2,8}|(?<=\()[SATB](?=\)))\b|([Mm]ezzo[\s-]?[Ss]opran\w*|[Ss]opran\w*|(?:[Cc]ontr)?[Aa]lt[oi]\w*|[Tt]enor\w*|[Bb]ar[iy]ton\w*|[Bb]ass(?:[oi]|es)?)\b)/g;
const EITHER = /\bor\b|(?<=[SATB])\/(?=[SATB])/;

/**
 * Which singers a library names, one by one: "Voice (Soprano, Tenor)", "SSATB", "3 Soprani, 2 Alti".
 * Nobody, where it says that it may be one or the other.
 */
export function singersSaid(words: string): string[] {
  const text = words.replace(/\b([SATB])\.(?=[SATB]\b)/g, '$1').replace(NOT_SUNG, ' ');
  if (EITHER.test(text)) return [];
  return [...text.matchAll(SAID)].flatMap(([, count = '', letters = '', word = '']) => {
    if (letters) return [...letters].map((one) => LETTERS[one]!);
    const one = VOICES.find(([rule]) => rule.test(word))?.[1];
    const many = { two: 2, three: 3 }[count.toLowerCase()] ?? (Number(count) || 1);
    return one ? Array.from({ length: many }, () => one) : [];
  });
}

/** What a library says of a piece in which somebody sings. */
export const SUNG =
  /voi[cs]e|vocal|cho(ir|rus)|\bsing|person|sopran|\balto\b|tenor|bar[iy]ton|\b[SATB]{2,8}\b/i;
const MANY = /cho(ir|rus)|ch[oœ]e?ur|\bcoro\b/i;
/** Those who sing with nobody but a bass and its chords, or an organ, are as many as there are lines. */
const FEW = /continuo|\borgan\b|\bbass\b/i;
const ROLES = /personae/i;

/** Whether the library names everybody who plays a piece, and nobody of them sings. */
function isPlayedOnly(words: string): boolean {
  const { named, isAll } = namedIn(words);
  return !SUNG.test(words) && ((isAll && named.length > 0) || /\binstruments\b/i.test(words));
}

// ---- who sings ----------------------------------------------------------------------

/** What people call the staves of a keyboard. */
const HANDS =
  /right|left|upper|lower|\bup\b|\bdown\b|\b[rl]h\b|top|bottom|treble|\bpiano|\borgan|harpsi|klavier|\bpf\b/i;

/** Which lines are sung. */
function sungAmong(lines: readonly Line[], parts: readonly Part[], words: string): boolean[] {
  if (isPlayedOnly(words)) return lines.map(() => false);
  // (A part with two staves is a keyboard's. The words of a hymn stand under its hands, too.)
  const isKeys = ({ voices: [first], name, program }: Line) => {
    if (lines.length === 1) return false;
    const own = parts.find((part) => part.voices.includes(first!))?.voices ?? [];
    const staves = lines.filter(({ voices }) => voices.some((v) => own.includes(v)));
    return (
      staves.length > 1 || (HANDS.test(name) && kindOf({ name, program: program ?? 0 }) === null)
    );
  };
  const isVoice = lines.map(
    ({ program }) => program !== undefined && kindOf({ program }) === 'voice',
  );
  const known = lines.map((line, i) => isVoice[i]! || (line.hasWords && !isKeys(line)));
  if (known.includes(true)) {
    // One whose words were not typed again is called like the others: "melA" and "melB", or by
    // another voice of a choir. (But a "soprano" beside a "voice" may be a keyboard's upper line.)
    const others = lines.flatMap(({ says }, i) => (known[i] && says ? [says] : []));
    const named = new Set(others.flatMap(({ voices }) => voices));
    const all = new Set(lines.flatMap((line) => (isKeys(line) ? [] : (line.says?.voices ?? []))));
    // (Of eight parts the words may stand under the basses only.)
    const isChoir = named.size > 1 || (named.size === 1 && all.size > 2);
    return lines.map((line, i) => {
      const { says, program = 0 } = line;
      if (known[i] || !says || program > 5) return known[i]!;
      const isVoice = says.voices.length > 0 && (named.size > 1 || !isKeys(line));
      return (says.isAny && others.some(({ isAny }) => isAny)) || (isVoice && isChoir);
    });
  }
  // A song without words, for a singer: the one line that is no keyboard's.
  const { named } = namedIn(words);
  const others = lines.flatMap((line, i) => (!isKeys(line) && kindOf(line) !== null ? [i] : []));
  const isOne = named.length === 2 && named[0]!.kind === 'voice' && named[1]!.kind === 'piano';
  return lines.map((_, i) => isOne && others.length === 1 && others[0] === i);
}

/** So few notes, beside so many, show some bars another way. A line without a name may be a little longer. */
const LITTLE = 0.12;
const NOT_MUCH = 0.3;

/**
 * Lines that show how to sing another one otherwise: a further verse on a staff of its own, the same
 * tune for a man, some bars for whoever wants them higher. Nobody sings both at once. For each of
 * them its place among the lines, and that of the other one.
 */
function versionsAmong(lines: readonly Line[]): Map<number, number> {
  const out = new Map<number, number>();
  const order = lines
    .map((_, i) => i)
    .sort((a, b) => lines[b]!.notes.length - lines[a]!.notes.length);
  order.forEach((mine, at) => {
    const { name, says, notes } = lines[mine]!;
    if (says?.isOne || says?.isMany || notes.length === 0) return;
    const met = order.slice(0, at).flatMap((its) => {
      const other = lines[its]!;
      const bars = new Set(other.notes.map(({ bar }) => bar));
      const inside = notes.filter(({ bar }) => bars.has(bar)).length;
      if (out.has(its) || inside < SAME * notes.length) return [];
      const keys = new Map<number, number[]>();
      for (const one of other.notes) keys.set(one.at, [...(keys.get(one.at) ?? []), one.midi]);
      const together = notes.filter(({ at: when }) => keys.has(when));
      const same = together.filter((one) =>
        keys.get(one.at)!.some((midi) => (midi - one.midi) % 12 === 0),
      ).length;
      const isNamed = says !== null && says.voices.length > 0;
      const part = notes.length / other.notes.length;
      const isVerse =
        (name === other.name || !(isNamed || other.says?.voices.length)) &&
        together.length >= 0.3 * notes.length &&
        same >= SAME * together.length;
      const isLittle = part <= (isNamed || !other.says?.voices.length ? LITTLE : NOT_MUCH);
      return isVerse || isLittle ? [{ its, together: together.length }] : [];
    });
    const [best] = met.sort((a, b) => b.together - a.together);
    if (best) out.set(mine, best.its);
  });
  return out;
}

/** Whether the name or the sound of a line is a singer's. */
const isSingers = ({ says, program }: Line): boolean =>
  (says !== null && !says.isOne) || (program !== undefined && kindOf({ program }) === 'voice');

/** Whether each of the sung lines is one person's, or a choir's. */
function areMany(sung: readonly Line[], words: string): boolean[] {
  const countOf = (some: readonly Line[]) => some.reduce((sum, line) => sum + line.count, 0);
  // Whom the names tell of are not counted: a soloist in front of a choir.
  const open = sung.filter(({ says }) => !says?.isOne);
  const count = countOf(open.filter(({ says }) => !says?.isMany));
  const isFew = count < 3 || (count === 3 && FEW.test(words)) || ROLES.test(words);
  // (Of a choir that a library names voice by voice, a typist may call some lines "tenors", and others "soprano".)
  const said = singersSaid(words).length;
  const isChoir =
    MANY.test(words) ||
    !isFew ||
    (!ROLES.test(words) &&
      said > 2 &&
      (sung.length === 1 || (count < countOf(open) && countOf(open) >= said)));
  return sung.map(({ says, hasChords }) => {
    if (says?.isOne) return false;
    // Nobody sings two notes at once.
    return says?.isMany || isChoir || hasChords;
  });
}

/** Names that programs give, and that say nothing of who sings. */
const NO_NAME = /^\W*(voices and strings|voices?|vocals?|(musicxml )?part.{0,3}|staff.{0,3})?\W*$/i;

/** The library calls every deep role a bass. One whose line lies as high as Papageno's is a baritone's. */
const ofRole = (said: string, { low, middle }: Span): string =>
  /^bass/i.test(said) && middle >= 56 && low >= 43 ? 'baritone' : said.toLowerCase();

/** What each voice of the sung lines is called: by the name of its line, or by what the library says, from the top down. */
function namesFor(sung: readonly Line[], many: readonly boolean[], words: string): string[][] {
  const said = singersSaid(words);
  // (Of a hymn on two staves nobody can say who is who. Each has to be there by himself.)
  const isEach =
    said.length === sung.reduce((sum, { count }) => sum + count, 0) &&
    sung.every(({ count, real }) => count === real.length);
  let next = 0;
  return sung.map(({ name, says, span, count, real, voices }, i) => {
    const own = says && !NO_NAME.test(name) ? name : null;
    const [first, ...others] = said.slice(next, (next += count));
    // Two who sing alone from one staff are two people.
    if (!many[i] && real.length > 1)
      return voices.map((v) => {
        const at = Math.max(0, real.indexOf(v));
        return (isEach && [first, ...others][at]) || `${own ?? 'Voice'} ${at + 1}`;
      });
    const isIts = isEach && others.length === 0 && reaches(first!, span);
    // (Where somebody has a role, the library knows whether it is a tenor's. So it does of an old
    // part that is called "Altus" or "Quintus", after the book that it stood in.)
    const isOther = sung.length === 1 ? says?.isOne : !many[i] && !reaches(own ?? '', span);
    if (own && isIts && isOther) return voices.map(() => `${own} (${ofRole(first!, span)})`);
    if (own) return voices.map(() => own);
    if (isIts) return voices.map(() => first!);
    return voices.map(() => (many[i] && sung.length === 1 ? 'Choir' : 'Voice'));
  });
}

/** Two lines sing the same words where nearly all syllables begin with a note of both, and few notes are left over. */
const FITS = 0.95;
const LEFT_OVER = 1.25;

/**
 * The bars, with words for whoever has none and sings the same ones: those of a hymn stand once,
 * between two staves, for all who sing it.
 */
function withSameWords(sheet: Sheet, lines: readonly Line[]): readonly SheetBar[] {
  const begins = sheet.voices.map(() => new Map<number, SheetEvent>());
  for (const { at, place } of heard(sheet, 0))
    begins[place.voice]!.set(at, sheet.bars[place.bar]!.voices[place.voice]![place.event]!);
  const said = sheet.voices.map((_, v) => [...begins[v]!].filter(([, { word }]) => word));
  const texts = lines.flatMap(({ hasWords, voices }) =>
    hasWords ? voices.flatMap((v) => (said[v]!.length > 0 ? [said[v]!] : [])) : [],
  );
  const gets = new Map<SheetEvent, SheetEvent>();
  for (const { real } of lines.filter(({ voices }) => voices.every((v) => !said[v]!.length))) {
    const [best] = real
      .flatMap((v) => texts.map((text) => ({ v, text })))
      .map((one) => ({ ...one, met: one.text.filter(([at]) => begins[one.v]!.has(at)) }))
      .filter(
        ({ v, text, met }) =>
          met.length >= FITS * text.length && begins[v]!.size <= LEFT_OVER * text.length,
      )
      .sort((a, b) => b.met.length - a.met.length);
    for (const [at, { word, joined }] of best?.met ?? []) {
      const event = begins[best!.v]!.get(at)!;
      gets.set(event, { ...event, word: word!, ...(joined ? { joined } : {}) });
    }
  }
  if (gets.size === 0) return sheet.bars;
  return sheet.bars.map((bar) => ({
    ...bar,
    voices: bar.voices.map((events) => events.map((event) => gets.get(event) ?? event)),
  }));
}

/** Printed in the treble clef, a tenor sounds an octave lower than a woman would. Many forget to say so. */
function isTypedHigh(name: string, { low, middle, high }: Span): boolean {
  const { voices = [] } = sungAs(name) ?? {};
  if (voices.includes('tenor')) return low >= 62 || (middle >= 65.5 && high > 74);
  return voices.includes('baritone') && middle >= 62 && (low >= 56 || high > 70);
}

/**
 * The page with its singers: every line that is sung has a singer's name, and the sound that says
 * whether one person sings it or a choir. `hasChords`: the names of chords stand above it.
 */
export function withSingers<Page extends Sung>(
  page: Page,
  words: string,
  hasChords: boolean,
): Page {
  const { sheet, parts } = page;
  const lines = linesOf(sheet);
  // (One voice by itself is a tune to learn. It is a song where chords stand above its words, or
  // where somebody is said to sing it.)
  const [first] = lines;
  const isTune =
    lines.length === 1 &&
    first!.count === 1 &&
    !(first!.hasWords && (hasChords || isSingers(first!) || SUNG.test(words)));
  if (isTune) return page;
  const isSung = sungAmong(lines, parts, words);
  const all = lines.filter((_, i) => isSung[i]);
  const isNote = all.map(({ name }) => isAside(name));
  const open = all.filter((_, i) => !isNote[i]);
  const versions = versionsAmong(open);
  const sung = open.filter((_, i) => !versions.has(i));
  const many = areMany(sung, words);
  const names = namesFor(sung, many, words);
  const roles = new Map<number, Partial<SheetVoice>>();
  const castAs = ({ voices, span }: Line, its: readonly string[], isMany: boolean) =>
    voices.forEach((v, k) =>
      roles.set(v, {
        name: its[k] ?? its[0]!,
        program: isMany ? CHOIR : PERSON,
        ...(sheet.voices[v]!.clef === 'treble' && isTypedHigh(its[k] ?? its[0]!, span)
          ? { clef: 'treble-8' }
          : {}),
      }),
    );
  sung.forEach((line, i) => {
    // (One person sings one note at a time. What else stands on the staff is for whoever wants it otherwise.)
    const called = line.voices.map((v, k) =>
      !many[i] && line.asides.includes(v) ? otherwise(names[i]![k]!) : names[i]![k]!,
    );
    castAs(line, called, many[i]!);
  });
  for (const [mine, its] of versions) {
    const i = sung.indexOf(open[its]!);
    castAs(open[mine]!, [otherwise(names[i]![0]!)], many[i]!);
  }
  all.forEach((line, i) => isNote[i] && castAs(line, [line.name], many[0] ?? false));
  // Nobody sings where the library says so, whatever the lines are called.
  if (isPlayedOnly(words))
    for (const line of lines)
      if (kindOf(line) === 'voice') for (const v of line.voices) roles.set(v, { program: 0 });
  return {
    ...page,
    sheet: {
      ...sheet,
      voices: sheet.voices.map((voice, v) => ({ ...voice, ...roles.get(v) })),
      bars: withSameWords(sheet, sung).map((bar) =>
        bar.clefs ? { ...bar, clefs: lowered(bar.clefs) } : bar,
      ),
    },
    parts: parts.map((part) => {
      const [name, ...more] = new Set(part.voices.map((v) => roles.get(v)?.name));
      return name && more.length === 0 ? { ...part, name } : part;
    }),
  };

  /** The clefs that change on the way, for whoever sings an octave lower than his page had said. */
  function lowered(clefs: NonNullable<SheetBar['clefs']>): NonNullable<SheetBar['clefs']> {
    return clefs.map((clef, v) =>
      clef === 'treble' && roles.get(v)?.clef === 'treble-8' ? 'treble-8' : clef,
    );
  }
}

type Sung = Pick<FileSong, 'sheet' | 'parts'>;

/**
 * The pages of one work, on which whoever has a role is the same person throughout: with one voice,
 * and by a full name where some page has only its beginning ("Sem").
 */
export function withRoles<Page extends Sung>(pages: readonly Page[]): Page[] {
  const isRole = ({ name = '', program }: SheetVoice) => {
    const says = program === PERSON ? sungAs(name) : null;
    return !!says?.isOne && says.voices.length === 0;
  };
  const keys = new Map<string, number[]>();
  for (const { sheet } of pages)
    if (sheet.voices.some(isRole))
      for (const { midi, place } of heard(sheet, 0)) {
        const voice = sheet.voices[place.voice]!;
        if (isRole(voice)) keys.set(voice.name!, [...(keys.get(voice.name!) ?? []), ...midi]);
      }
  const names = [...keys.keys()];
  const inFull = (name: string) =>
    names.find((other) => other.startsWith(name) && /^\p{L}/u.test(other.slice(name.length))) ??
    name;
  const called = new Map(
    names.map((name) => {
      const full = inFull(name);
      const its = names.filter((other) => inFull(other) === full).flatMap((one) => keys.get(one)!);
      const singer = singerOf({ name: full }, spanOf(its));
      return [name, `${full} (${singer === 'basso' ? 'bass' : singer})`];
    }),
  );
  const renamed = <T extends { name?: string }>(one: T): T =>
    one.name && called.has(one.name) ? { ...one, name: called.get(one.name)! } : one;
  return pages.map((page) => ({
    ...page,
    sheet: {
      ...page.sheet,
      voices: page.sheet.voices.map((voice) => (isRole(voice) ? renamed(voice) : voice)),
    },
    parts: page.parts.map(renamed),
  }));
}
