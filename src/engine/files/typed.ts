// What the typists of the free pieces wrote at the notes and beside them. A
// note file of LilyPond's says nothing of slurs, dots and trills. So the files
// that come with the app have remarks of our own (scripts/pieces.py), in the
// words that LilyPond has for these things. Here they become what stands on a
// page: signs in ABC writing, letters and wedges, words, and repeats.

import type { Letter } from '../music/notes';
import { eachOnce } from '../score/asks';
import { FADES, GROWS } from '../score/loudness';
import { eventTicks, type Sheet, type SheetEvent } from '../score/sheet';
import { HAIR, TICKS_PER_WHOLE } from '../score/ticks';
import type { Mark, Placed } from './filesong';
import { standLoud, type Loudness, type Spot } from './loud';
import type { Remark } from './midifile';
import type { Reading } from './reading';
import { sending } from './ways';
import { meaning, standWords, tidy, type Worded } from './words';

const SWELLS = [...GROWS, ...FADES].map((name) => `!${name}!`).join('');
/** What the signs are called in ABC writing. What is not here is not printed, such as the feet of an organist. */
const SIGNS: Readonly<Record<string, string>> = {
  staccato: '.',
  staccatissimo: '!wedge!',
  tenuto: '!tenuto!',
  accent: '!accent!',
  marcato: '!marcato!',
  portato: '!tenuto!.',
  espressivo: SWELLS,
  // The finger that takes a key, counted from the thumb. An open string has 0.
  f0: '!0!',
  f1: '!1!',
  f2: '!2!',
  f3: '!3!',
  f4: '!4!',
  f5: '!5!',
  trill: '!trill!',
  prall: '!uppermordent!',
  mordent: '!lowermordent!',
  // (Longer ones, which begin or end in this way or that. Whoever plays them shakes.)
  prallprall: '!trill!',
  prallmordent: '!trill!',
  downprall: '!trill!',
  upprall: '!trill!',
  downmordent: '!trill!',
  upmordent: '!trill!',
  prallup: '!trill!',
  pralldown: '!trill!',
  lineprall: '!trill!',
  turn: '!turn!',
  slashturn: '!turn!',
  haydnturn: '!turn!',
  reverseturn: '!invertedturn!',
  fermata: '!fermata!',
  shortfermata: '!fermata!',
  longfermata: '!fermata!',
  verylongfermata: '!fermata!',
  arpeggio: '!arpeggio!',
  downbow: '!downbow!',
  upbow: '!upbow!',
  stopped: '!+!',
  open: '!open!',
};
/** The order in which they stand at a note: what is nearest to its head comes first. */
const RANK = Object.keys(SIGNS);
/** (Those of a chord stand as its keys do, from the lowest to the highest.) */
const rankOf = (name: string): number => RANK.indexOf(/^f\d$/.test(name) ? 'f0' : name);

/** Strokes through a stem say that the note is struck again and again: in sixteenths where the word is "x16". */
const STROKES = /^x(\d+)$/;

/** After how long a note is struck again that has strokes through its stem. */
export function shakenEvery(names: readonly string[] = []): number | undefined {
  const [each] = names.flatMap((name) => STROKES.exec(name)?.[1] ?? []);
  return each ? TICKS_PER_WHOLE / Number(each) : undefined;
}

/** The signs of a note, as they stand at one of the shapes in which it is written. */
export function signText(names: readonly string[], { shape }: Pick<SheetEvent, 'shape'>): string {
  const known = names.filter((name) => name in SIGNS).sort((a, b) => rankOf(a) - rankOf(b));
  const own = eachOnce(known.map((name) => SIGNS[name]!));
  const every = shakenEvery(names);
  // (A note with flags has as many strokes less.)
  const flags = Math.max(0, Math.log2(shape.base / 4));
  const strokes = every
    ? Math.min(4, Math.round(Math.log2(TICKS_PER_WHOLE / 4 / every)) - flags)
    : 0;
  return [...own, ...(strokes > 0 ? [`!${'/'.repeat(strokes)}!`] : [])].join('');
}

interface Name {
  letter: Letter;
  alter: number;
}

/** What stands beside the notes of a staff: how loud it is to be, words, and signs that belong to whatever is struck there. */
interface Beside {
  loud: Loudness;
  words: Worded[];
  /** (One that stands above a rest goes for whatever is there.) */
  signs: { spot: Spot; name: string; isAtRest?: boolean }[];
}

/** Rests with a sign above them: where each one begins, how long it is in print, and the signs. */
export const restsIn = (
  said: readonly Remark[],
): { at: number; ticks: number; names: string[] }[] =>
  said.flatMap(({ at, text }) => {
    const [, above, below = 1, names] = /^rest (\d+)(?:\/(\d+))? (.*)$/.exec(text) ?? [];
    return names
      ? [{ at, ticks: (TICKS_PER_WHOLE * +above!) / +below, names: names.split(' ') }]
      : [];
  });

/** Takes the remarks of a staff apart. `spotOf` says in which bar a moment lies, and where in it. */
export function besideOf(said: readonly Remark[], spotOf: (at: number) => Spot): Beside {
  const out: Beside = { loud: { letters: [], wedges: [] }, words: [], signs: [] };
  const { letters, wedges } = out.loud;
  const staff = 1;
  /** Letters that the typist kept off the page count only where the page has none at all. */
  const isBare = !said.some(({ text }) => /^(seen )?loud /.test(text));
  const say = (spot: Spot, text: string) => {
    if (sending(text)) return;
    const { names, grows, sign, says } = meaning(text);
    if (names?.length) letters.push({ staff, spot, names });
    if (grows !== undefined) wedges.push({ staff, grows, from: spot });
    if (sign) out.signs.push({ spot, name: sign });
    if (says) out.words.push({ staff, spot, text: says });
  };
  for (const { at, text } of [...said].sort((a, b) => a.at - b.at)) {
    if (text.startsWith('heard ') && !isBare) continue;
    const [what, ...rest] = text.replace(/^(heard|seen) /, '').split(' ');
    const words = rest.join(' ').trim();
    const spot = spotOf(at);
    if (what === 'loud' || what === 'words') say(spot, words);
    else if (what === 'mark') out.words.push({ staff, spot, text: tidy(words) });
    else if (what === 'wedge') {
      const open = wedges.findLast(({ to }) => !to);
      const [way] = rest;
      if (way !== '!') wedges.push({ staff, grows: way === '<', from: spot });
      // (One that was said in words goes on to what is said next, and has no end.)
      else if (open) open.to = spot;
    } else if (what === 'breath') out.signs.push({ spot, name: 'breath' });
  }
  for (const { at, ticks, names } of restsIn(said))
    for (const name of names.filter((one) => SIGNS[one] === '!fermata!' && ticks > HAIR))
      out.signs.push({ spot: spotOf(at), name, isAtRest: true });
  return out;
}

/** The words and signs that send whoever plays elsewhere, wherever they were typed. Over a bar line they go for the notes before it. */
export const sendingIn = (
  said: readonly Remark[],
): (Omit<Mark, 'bar'> & { isBehind: boolean })[] => [
  ...said.flatMap(({ at, text }) => {
    const [, isAbove, words] = /^(?:words|(all ad-hoc)) (.*)$/.exec(text) ?? [];
    const its = words && sending(words);
    return its ? [{ at, ...its, isBehind: !!isAbove && !its.signs }] : [];
  }),
  ...restsIn(said).flatMap(({ at, names }) => {
    const signs = signsSending(names);
    return signs ? [{ at, signs, isBehind: false }] : [];
  }),
];

/** The same signs at a note. */
export const signsSending = (names: readonly string[] | undefined): string =>
  (names ?? []).map((name) => (/^(segno|coda)$/.test(name) ? `!${name}!` : '')).join('');

/** What stands above the top staff and goes for everybody: names of sections, changes of the speed. */
export const aboveOf = (said: readonly Remark[], spotOf: (at: number) => Spot): Beside =>
  besideOf(
    said.flatMap(({ at, text }) => {
      const [, what, words] = /^(speed|all ad-hoc) (.*)$/.exec(text) ?? [];
      // (The first word for the speed stands beside its number. And a fermata over a bar line is nobody's.)
      const isElsewhere = what === 'speed' && at < TICKS_PER_WHOLE / 64;
      return !words || isElsewhere || /^(𝄐|scripts\.[ud]?fermata)/u.test(words)
        ? []
        : // (A single letter is the name of a section.)
          [{ at, text: `${/^\(?\w{1,2}\)?$/.test(words) ? 'mark' : 'words'} ${words}` }];
    }),
    spotOf,
  );

/** What is said here and not there at the same moment. Between the hands of a keyboard it stands once. */
export function unlessBeside(left: Beside, right: Beside): Beside {
  const isAt = (a: Spot, b: Spot) => a[0] === b[0] && Math.abs(a[1] - b[1]) <= HAIR;
  return {
    loud: {
      letters: left.loud.letters.filter(
        ({ spot, names }) =>
          !right.loud.letters.some(
            (one) => isAt(one.spot, spot) && one.names.join() === names.join(),
          ),
      ),
      wedges: left.loud.wedges.filter(
        ({ from, grows }) =>
          !right.loud.wedges.some((one) => isAt(one.from, from) && one.grows === grows),
      ),
    },
    words: left.words.filter(
      ({ spot, text }) => !right.words.some((one) => isAt(one.spot, spot) && one.text === text),
    ),
    signs: left.signs,
  };
}

/** The signs that make several strokes out of a note. */
const SHAKEN = new Set(RANK.filter((name) => /trill|mordent|turn/.test(SIGNS[name]!)));
export const isShaken = (signs: readonly string[] | undefined): boolean =>
  signs?.some((name) => SHAKEN.has(name)) ?? false;

/** A note on which a sign can be put. */
interface Struck {
  midi: number;
  start: number;
  end: number;
  signs?: readonly string[];
}

/** Gives their sign to the notes under a trill that has a wavy line: the one with which it begins, and those that follow it. */
export function trillsOn(notes: Struck[], said: readonly Remark[]): void {
  const lines = said.filter(({ text }) => /^trill (begins|ends)/.test(text));
  if (lines.length === 0) return;
  for (const { at, text } of lines) {
    if (!text.startsWith('trill begins')) continue;
    // (One that nobody ended is over with its note.)
    const to =
      lines.find((one) => one.at > at + HAIR && one.text.startsWith('trill ends'))?.at ?? at;
    /** Of several that begin together the one that is held longest, and the highest of these. */
    const from = (moment: number) =>
      notes
        .filter(({ start }) => Math.abs(start - moment) <= HAIR)
        .sort((a, b) => b.end - a.end || b.midi - a.midi)[0];
    let note = from(at);
    while (note) {
      if (!isShaken(note.signs)) note.signs = [...(note.signs ?? []), 'trill'];
      note = note.end < to - HAIR ? from(note.end) : undefined;
    }
  }
}

/** What the typist calls each key: from a moment on, and until he calls it something else. */
export function typedNames(said: readonly Remark[]): (midi: number, at: number) => Name | null {
  const calls = new Map<number, { at: number; name: Name }[]>();
  for (const { at, text } of said) {
    const [, key, letter, sign] = /^letter (\d+) ([A-G])(#+|b+)?$/.exec(text) ?? [];
    if (!key) continue;
    const alter = (sign?.length ?? 0) * (sign?.startsWith('b') ? -1 : 1);
    const pc = Number(key) % 12;
    calls.set(pc, [...(calls.get(pc) ?? []), { at, name: { letter: letter as Letter, alter } }]);
  }
  return (midi, at) => {
    const pc = ((midi % 12) + 12) % 12;
    const known = calls.get(pc)?.findLast((one) => one.at <= at + HAIR)?.name;
    const plain = 'C D EF G A B'[pc];
    return known ?? (plain === ' ' || !plain ? null : { letter: plain as Letter, alter: 0 });
  };
}

/** The page with what stands beside the notes of some of its voices, which are one staff's or one player's. */
export function withBeside(
  sheet: Sheet,
  voices: readonly number[],
  { loud, words, signs }: Beside,
  starts: readonly number[],
): Sheet {
  if (loud.letters.length + loud.wedges.length + words.length + signs.length === 0) return sheet;
  const readings = voices.map((v): Reading => {
    const bars = new Map<number, Placed[]>();
    sheet.bars.forEach((bar, b) => {
      let at = 0;
      const list = bar.voices[v]!.map((event) => {
        const placed = { at, event };
        at += eventTicks(event);
        return placed;
      });
      bars.set(b, list);
    });
    return { staff: 1, bars };
  });
  standLoud(loud, readings, starts);
  standWords(words, readings, starts);

  /** Everything that is printed of these voices, in the order of time. */
  const all = readings
    .flatMap(({ bars }) =>
      [...bars].flatMap(([b, list]) =>
        list.map((placed) => ({ placed, from: starts[b]! + placed.at })),
      ),
    )
    .filter(({ placed }) => !placed.event.unseen)
    .sort((a, b) => a.from - b.from);
  const momentOf = ([bar, at]: Spot) => (starts[bar] ?? 0) + at;
  /** What begins at a moment, a rest before a note, or else whatever goes on there. */
  const atRest = (moment: number) => {
    const there = all.filter(({ from }) => Math.abs(from - moment) <= HAIR);
    return (
      there.find(({ placed }) => !placed.event.pitches[0]) ??
      there[0] ??
      all.findLast(
        ({ placed, from }) => from < moment && from + eventTicks(placed.event) > moment + HAIR,
      )
    );
  };
  for (const { spot, name, isAtRest } of signs) {
    const moment = momentOf(spot);
    const isBreath = name === 'breath';
    const its = isBreath
      ? all.findLast(({ placed, from }) => from < moment - HAIR && placed.event.pitches.length > 0)
      : isAtRest
        ? atRest(moment)
        : all.find(
            ({ placed, from }) => Math.abs(from - moment) <= HAIR && placed.event.pitches[0],
          );
    if (!its) continue;
    const { event } = its.placed;
    const text = isBreath ? '!breath!' : signText([name], event);
    if (!event.signs?.includes(text))
      its.placed.event = { ...event, signs: `${event.signs ?? ''}${text}` };
  }
  return {
    ...sheet,
    bars: sheet.bars.map((bar, b) => ({
      ...bar,
      voices: bar.voices.map((events, v) => {
        const own = voices.indexOf(v);
        return own < 0 ? events : readings[own]!.bars.get(b)!.map(({ event }) => event);
      }),
    })),
  };
}

// ---- what is said for everybody ---------------------------------------------------------

/** Where the page has a sign of a repeat: in ticks from the beginning. */
export interface Turn {
  at: number;
  opens?: boolean;
  closes?: boolean;
  /** A bracket begins, with its number, or is over. */
  ending?: string;
  endsBracket?: boolean;
  double?: boolean;
}

/** The repeats of a piece, from the typist's orders and from bar lines that were typed by hand. */
export function turnsIn(said: readonly Remark[]): Turn[] {
  const at = new Map<number, Turn>();
  const say = (time: number, what: Omit<Turn, 'at'>) => {
    const near = [...at.keys()].find((one) => Math.abs(one - time) <= HAIR) ?? time;
    at.set(near, { at: near, ...at.get(near), ...what });
  };
  for (const { at: time, text } of said) {
    const [what, how = '', numbers = ''] = text.split(' ');
    if (what === 'again') say(time, how === 'begins' ? { opens: true } : { closes: true });
    else if (what === 'ending')
      say(time, how === 'begins' ? { ending: numbers } : { endsBracket: true });
    else if (what === 'bar') {
      const isBoth = /:\.*\|?\.*:|:\|\.\|:/.test(how) && !/\|:$/.test(how.replace(/^:\S*?\|:/, ''));
      if (isBoth || /^:/.test(how)) say(time, { closes: true });
      if (isBoth || /^[.|]*:|:$/.test(how.replace(/-.*$/, ''))) say(time, { opens: true });
      if (how === '||') say(time, { double: true });
    }
  }
  return [...at.values()].sort((a, b) => a.at - b.at);
}

/** The chords that stand above the staff, by their names. */
export const chordsIn = (said: readonly Remark[]): { at: number; name: string }[] =>
  said.flatMap(({ at, text }) => (text.startsWith('chord ') ? [{ at, name: text.slice(6) }] : []));

/** Longer than this is no piece's name of a speed. */
const LONGEST = 48;
/** How a piece goes, in the words with which it begins: "Langsam, zart". */
export const moodIn = (said: readonly Remark[]): string | undefined =>
  said
    .filter(({ at, text }) => at < TICKS_PER_WHOLE / 64 && text.startsWith('speed '))
    .map(({ text }) => tidy(text.slice(6)))
    .find((text) => text && text.length <= LONGEST);
