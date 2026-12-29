// A page of music as somebody at a piano would play it, for whoever wants to
// hear what it is, or whether it is right: all that stands on it, with the
// tune in front. Under a tune that has only chord letters the left hand plays
// those. What comes of it is a piece (see engine/player/piece), which the bar
// at the bottom of the page plays, part by part.

import { listed } from '../../app/format';
import { prefs, savePrefs } from '../../app/state';
import { DRUM_KIT, hitDrum } from '../../audio/drums';
import { audio, type SequenceEvent } from '../../audio/engine';
import { fetchInstrument, mannersIn, wantNow, withInstruments } from '../../audio/instruments';
import { beginLanes } from '../../audio/lanes';
import { BESIDE_DRUMS, MANY, stage, stageInHall, stageWithDrums, wallsAt } from '../../audio/stage';
import { drumsUsed, isSkin, type DrumHit } from '../../engine/drums/kit';
import type {
  Mark,
  Piece,
  PieceBar,
  PiecePart,
  Seats,
  Sits,
  Spot,
  SungSpot,
} from '../../engine/player/piece';
import { keptOf, seatsFrom, type KeptSeats } from '../../engine/player/stage';
import { accompanyScore, accompanySheet, type Touch } from '../../engine/score/accompany';
import type { Place } from '../../engine/score/edit';
import { heard, type Heard } from '../../engine/score/pen';
import {
  evened,
  levelBy,
  levelsIn,
  loudLines,
  timesOf,
  type Level,
  type Standing,
} from '../../engine/score/loudness';
import type { PartSaid } from '../../engine/score/abc';
import { littleNotes } from '../../engine/score/little';
import { clockOf, waiting, type Eye, type Timed } from '../../engine/score/pace';
import { pacing, played, type Key, type Part } from '../../engine/score/playing';
import {
  CALLED,
  isOrchestra,
  isSinger,
  isVoice,
  playersOf,
  spanOf,
  sungAmong,
  type Instrument,
  type Span,
} from '../../engine/score/players';
import { asksOf, namesOfSigns, type Asks } from '../../engine/score/asks';
import { rolledBy, strikesOf, type Strike } from '../../engine/score/figures';
import { flowOf, holdsOf } from '../../engine/score/flow';
import { isAside, namesOfStaves, ownersIn, partsAmong } from '../../engine/score/names';
import { orderOf } from '../../engine/score/repeats';
import { lengthOf } from '../../engine/score/resume';
import { aloneIn, levelsOf, saidIn, type Said } from '../../engine/score/says';
import { driftOf } from '../../engine/score/beside';
import { stepsOf } from '../../engine/score/ornaments';
import { crowdsOf, desksOf, placesOfFew, strokesOf, type Desk } from '../../engine/score/seats';
import {
  atPaceOf,
  breathsOf,
  type Breath,
  type Stretch,
  type Asked as Sung,
} from '../../engine/score/singer';
import type { Phrased } from '../../engine/score/strokes';
import {
  barsInTime,
  beatTicksFor,
  parseScore,
  performAllNotes,
  performDrums,
  performEyes,
  TICKS_PER_QUARTER,
  ticksToSeconds,
  type Score,
} from '../../engine/score/score';
import {
  barNumber,
  eventTicks,
  eyesOf,
  inForce,
  inTime,
  loudnessOf,
  shapeTicks,
  signed,
  type Sheet,
  type SheetKey,
} from '../../engine/score/sheet';
import { usualTempo } from '../../engine/score/usual';
import { playersOfSheet, sungIn } from '../../engine/score/who';
import type { Song } from '../../engine/songs/library';
import { saidOf, together } from '../../engine/songs/whole';

/** Seconds that a quarter note takes. */
export function secondsPerQuarter(sheet: Sheet): number {
  const beat = beatTicksFor(sheet.meter) / TICKS_PER_QUARTER;
  return 60 / (sheet.tempo ?? usualTempo(sheet.meter)) / beat;
}

/** What a bar says of its beats where each of them falls into three. */
const inThrees = (beat: number): Pick<PieceBar, 'isThrees'> =>
  beat === (3 * TICKS_PER_QUARTER) / 2 ? { isThrees: true } : {};

/** How long a piece takes to come to its end, in quarter notes. */
const LAST_STRETCH = 5;

/** What the parts are called that stand on no staff. */
export const CHORDS = 'chords';
export const DRUMS = 'drums';

/** What is asked of the sound card for a stroke on a drum: its place in time is all that it has. */
const STROKE = 0.2;

/** How long a drum stays lit, in seconds. */
const LIT = 0.12;

/** What there is to know of a voice for the row that it gets among the parts. */
export interface VoiceSeen {
  staff: number;
  clef: string;
  /** What its file calls it, the sound that it gives it, and whether that is somebody who sings. */
  name?: string;
  program?: number;
  isSung?: boolean;
  /** The staves of one player have the same number. */
  brace?: number;
  /** What the app has called it since the file was read. */
  called?: string;
}

interface Beaten {
  at: number;
  hit: DrumHit;
}

/** How loud a big drum is that goes along with an old score, beside one that carries a band. */
const BEHIND = 0.35;

/**
 * The strokes on the drums, as things to be played: `at` in seconds from the beginning. They pass
 * the same desk as everybody else, and are not the ones who step back there.
 */
function drumEvents(strokes: readonly Beaten[], lane: number, isMany: boolean): SequenceEvent[] {
  // One drum by itself is no drum kit: somebody beats it in a pavan, or at the end of an overture.
  const isAlone = strokes.every(({ hit }) => hit.key === strokes[0]!.hit.key);
  // (A hall makes everybody louder. Only a triangle and its like need that.)
  const from = isMany ? MANY : BESIDE_DRUMS;
  const beside = ({ key }: DrumHit) =>
    isAlone ? (isSkin(key) ? BEHIND / from : 1 / BESIDE_DRUMS) : 1 / from;
  return strokes.map(({ at, hit }) => ({
    at,
    dur: STROKE,
    midi: [],
    lane,
    play: (when, into) =>
      void hitDrum(audio(), hit, when, into, prefs.value.drumVolume * beside(hit)),
  }));
}

/** Whether each part is to sound as its own instrument: the learner may want everything on the piano. */
const asWritten = () => prefs.value.ownSounds;

/** The instruments among them, each once. */
export const instrumentsOf = (players: readonly (Instrument | null)[]): Instrument[] => [
  ...new Set(players.filter((one) => one !== null)),
];

/** The same as a sentence, in which nobody who sings is said to play: "Sung by the tenor, and played by the piano." */
export function sayHeard(players: readonly (Instrument | null)[], hasDrums = false): string {
  const sung = players.filter(isVoice);
  const others = players.filter((one) => !isVoice(one));
  if (sung.length === 0) return `Played by ${heardIn(others, hasDrums)}.`;
  if (others.length === 0 && !hasDrums) return `Sung by ${heardIn(sung)}.`;
  const names = others.length > 0 ? heardIn(others, hasDrums) : 'the drums';
  return `Sung by ${heardIn(sung)}, and played by ${names}.`;
}

/** Who is heard when a piece plays, in words: "the flute, the cello, the piano and the drums". */
function heardIn(players: readonly (Instrument | null)[], hasDrums = false): string {
  const names = instrumentsOf(players).map((one) => `the ${CALLED[one]}`);
  return listed([
    ...names,
    ...(players.includes(null) || players.length === 0 ? ['the piano'] : []),
    ...(hasDrums ? ['the drums'] : []),
  ]);
}

/** One note that stands on a page, in seconds. */
interface Line<M> {
  /** Where it stands on the page. A part that is not on the page has none. */
  mark?: M;
  voice: number;
  at: number;
  dur: number;
  midi: number;
  /** The highest of those that begin with it in its voice. */
  isTop: boolean;
  /** How loud the page wants it, where that says anything. */
  loud?: Level[];
  word?: string;
  joined?: boolean;
  /** The little notes before it, or before its chord. */
  little?: readonly number[];
  /** One of these is this note, and is held into it. */
  isLittleHeld?: boolean;
  isLittle?: boolean;
  /** A line, a dot or a trill that the page has at it. */
  asks?: Asks;
  /** One player has it, where the others of the group rest. */
  isAlone?: boolean;
}

/** All that a page asks for, before anybody plays it. */
interface Asked<M> {
  lines: Line<M>[];
  /** The chords that go under a tune. */
  under: Key[];
  strokes: Beaten[];
  bars: PieceBar[];
  /** Each voice, and who plays it. */
  voices: readonly VoiceSeen[];
  players: (Instrument | null)[];
  hasPedal: boolean;
  /** Over how many seconds it slows down at its end. */
  slowsOver: number;
  isExact?: boolean;
}

export interface Performance<M> {
  /**
   * The notes come first, in the order of `marks`, and the little ones behind the others, then the chords under them, then
   * the further strokes of those that are struck several times, then the drums.
   */
  events: SequenceEvent[];
  marks: (M | undefined)[];
  /** What each lane of the events is. */
  parts: PiecePart[];
  /** Those of them that rest to begin with, for they only show something another way. */
  asides: readonly string[];
  /** In which lane each voice of the page is. */
  lanes: readonly number[];
  /** Who plays each of those parts: an instrument of which there are recordings, or nobody but the piano. */
  players: (Instrument | null)[];
  hasDrums: boolean;
  /** Many play it, each in their seat, and it is heard in a hall. */
  isOrchestra: boolean;
  bars: PieceBar[];
  words: SungSpot[];
}

const byTime = (a: Spot, b: Spot) => a.at - b.at;

/** The syllables of the first voice that has any. One that is held over several notes lasts until the next one, or a rest. */
function wordsOf<M extends Mark>(lines: readonly Line<M>[], at: (i: number) => number): SungSpot[] {
  const voice = Math.min(...lines.map((line) => (line.word ? line.voice : Infinity)));
  const its = lines
    .map((line, i) => ({ ...line, at: at(i) }))
    .filter((line) => line.voice === voice && line.isTop)
    .sort(byLine);
  const out: SungSpot[] = [];
  for (const { mark, at: from, dur, midi, word, joined } of its) {
    const last = out.at(-1);
    if (word)
      out.push({
        ...(mark === undefined ? {} : { mark }),
        at: from,
        dur,
        high: midi,
        word,
        ...(joined ? { joined } : {}),
      });
    else if (last && from - (last.at + last.dur) < REST) last.dur = from + dur - last.at;
  }
  return out;
}
const byLine = (a: { at: number }, b: { at: number }) => a.at - b.at;
/** A gap this long between two notes is a rest, in seconds. Fingers let go a little earlier than that anyway. */
const REST = 0.3;

const ORDINARY: readonly Level[] = [{ at: 0, level: 0 }];

/** The same keys, all of them turned up or down so that the piece as a whole is as loud as one without signs. */
function evenly(keys: Key[]): Key[] {
  if (!keys.some(({ loud }) => loud)) return keys;
  const by = evened(keys.map(({ dur, loud = ORDINARY }) => ({ dur, loud })));
  return keys.map(({ loud = ORDINARY, ...key }) => ({
    ...key,
    loud: loud.map(({ at, level }) => ({ at, level: level + by })),
  }));
}

/** All that is played of a page: its notes, and the little ones behind them, which light the note that they adorn. */
function withLittle<M>(lines: readonly Line<M>[]): Line<M>[] {
  const { little, moved } = littleNotes(lines);
  return [
    ...lines.map((line, i) => ({ ...line, ...moved.get(i) })),
    ...little.map(({ of, at, dur, midi }): Line<M> => {
      const { mark, voice, loud } = lines[of]!;
      return {
        ...(mark === undefined ? {} : { mark }),
        ...(loud ? { loud: [{ at, level: loud[0]!.level }] } : {}),
        voice,
        at,
        dur,
        midi,
        isTop: true,
        isLittle: true,
      };
    }),
  ];
}

/** The same, but the last of the notes that have dots under a curved line is as long as the others: the line leads to it, and nowhere from it. */
function withLastOnes<M>(lines: Line<M>[]): Line<M>[] {
  /** The notes of each voice that began last, and whether such a line leads to them, and on from them. */
  const groups = new Map<number, { at: number; until: number; isLed: boolean; goesOn: boolean }>();
  const out = [...lines];
  const inOrder = lines.map((_, i) => i).sort((a, b) => lines[a]!.at - lines[b]!.at);
  for (const i of inOrder) {
    const { at, dur, voice, asks = {} } = lines[i]!;
    let group = groups.get(voice);
    if (!group || at - group.at > AT_ONCE) {
      const isLed = group?.goesOn === true && Math.abs(at - group.until) < AT_ONCE;
      const goesOn = asks.isDotted === true && asks.over === true;
      group = { at, until: at + dur, isLed, goesOn };
      groups.set(voice, group);
    }
    if (group.isLed && asks.isDotted) out[i] = { ...lines[i]!, asks: { ...asks, isCarried: true } };
  }
  return out;
}
/** What begins so many seconds after something is over follows it at once. */
const AT_ONCE = 0.01;

/** So much of its time a note with a dot is heard: half of it, and three quarters where a line over the dots says that one bow plays them all, or a stroke that each is to be broad. */
const shareOf = ({ isDotted, isCarried, over }: Asks) =>
  isDotted ? (over || isCarried ? 0.75 : 0.5) : 1;
/** The last note under a curved line is let go gently: so many times as loud as the others, 1.5 dB less. */
const SIGH = 0.84;

/** For every note that somebody holds, with a bow or a breath, how it hangs together with its neighbours. */
function flowsOf<M>(
  lines: readonly Line<M>[],
  keys: readonly Key[],
  struck: readonly { at: number }[],
  paced: (at: number) => number,
) {
  const holds = lines.map((_, i) => holdsOf(keys[i]!.as));
  if (!holds.some(Boolean)) return [];
  const flows = flowOf(
    lines.map(({ midi, voice, asks = {}, isLittle }, i) => {
      const { at } = struck[i]!;
      const isTied = !asks.isDotted;
      return {
        ...{ at, dur: Math.max(0, paced(keys[i]!.over!) - at), midi, voice },
        // (Little notes are never played on a bow of their own.)
        on: isTied && (asks.over || isLittle) === true,
        isSung: isTied && holds[i] === 'voice',
      };
    }),
  );
  return flows.map(({ lasts, rest, ...joins }, i) => {
    if (!holds[i]) return undefined;
    const { asks = {} } = lines[i]!;
    const share = shareOf(asks);
    return {
      ...joins,
      lasts: lasts * share,
      isSung: holds[i] === 'voice',
      phrased: {
        ...joins,
        rest: rest + lasts * (1 - share),
        ...(asks.isDotted && !asks.over ? { isDotted: true } : {}),
        ...(asks.ornament ? { ornament: asks.ornament } : {}),
      },
    };
  });
}

/** How a stroke hangs together with its neighbours, where its note has several: all of them but the first one follow another on the same key. */
const again = (phrased: Phrased, isLater: boolean, isLast: boolean): Phrased => ({
  ...(isLast ? phrased : { ...(phrased.follows ? { follows: true } : {}), rest: 0, repeats: true }),
  ...(isLater ? { follows: true, isJoined: false } : {}),
});

/** How loud an ordinary note is. */
const USUAL = 0.28;

/** Of these an orchestra has many who play one part together. */
const GROUPS: ReadonlySet<Sits['who']> = new Set(['violins', 'viola', 'cello', 'bass']);

/** A note of somebody who sings alone, before it is known in which breath. */
export interface Sings extends Omit<Sung, 'isNew'> {
  /** Its place among the events. */
  i: number;
  desks?: readonly Desk[];
  /** Which part it is of. */
  lane: number;
  word?: string;
  /** A curved line leads on from it to the next one. */
  isOver: boolean;
  isLittle: boolean;
}

/**
 * Has the lines of single singers sung: not note by note, but from breath to breath. A syllable begins where a word
 * stands. Where a stretch has none, every note is one, unless a curved line leads to it.
 */
export function breathe(events: SequenceEvent[], sings: readonly Sings[]): void {
  for (const lane of new Set(sings.map((one) => one.lane))) {
    const its = sings.filter((one) => one.lane === lane).sort(byLine);
    const own = its[0]!.desks?.[0]?.own ?? 0;
    const notes = its.map(({ at, dur, ...one }) => {
      const from = at + driftOf(own, at);
      return { ...one, at: from, dur: at + dur + driftOf(own, at + dur) - from };
    });
    /** Which notes follow each other without a rest, and whether words stand under them. */
    const hasWords: boolean[] = [];
    let until = -Infinity;
    const phrase = notes.map(({ at, dur, word }) => {
      if (at > until + REST) hasWords.push(false);
      until = Math.max(until, at + dur);
      if (word) hasWords[hasWords.length - 1] = true;
      return hasWords.length - 1;
    });
    const isOver = new Map<number, boolean>();
    const isNew = notes.map(({ word, voice, ...one }, n) => {
      const isTied = isOver.get(voice) === true;
      isOver.set(voice, one.isOver);
      return hasWords[phrase[n]!] ? word !== undefined : !isTied;
    });
    // (A syllable begins with the little notes before its own.)
    for (let n = notes.length - 1; n > 0; n -= 1)
      if (isNew[n] && notes[n - 1]!.isLittle && !notes[n]!.isLittle)
        [isNew[n - 1], isNew[n]] = [true, false];
    const stretches = breathsOf(notes.map((one, n) => ({ ...one, isNew: isNew[n]! })));
    notes.forEach(({ i, at, desks }, n) => {
      const event = events[i]!;
      const sung = stretches[n];
      if (!sung) return void (events[i] = { ...event, midi: [] });
      const { as } = event.how!;
      events[i] = {
        ...{ at, dur: sung.to - sung.from, midi: event.midi, lane },
        // (How loud it is stands in the breath.)
        how: { gain: USUAL, ...(as ? { as } : {}), ...(desks ? { desks } : {}), sung },
      };
    });
  }
}

/** By how many decibels a key is louder so many seconds after its beginning, where the page says that it grows. */
const levelAfter = ({ at, loud }: Key, seconds: number): number =>
  loud ? levelBy(loud, at + seconds) - loud[0]!.level : 0;

/** Has a page played: everything that sounds, and what each part of it does. */
function performed<M extends Mark>(asked: Asked<M>): Performance<M> {
  const { under, strokes, bars, voices, players, hasPedal, slowsOver, isExact = false } = asked;
  const lines = withLastOnes(withLittle(asked.lines));
  const isAlone = players.length === 1 && under.length === 0;
  const isMany =
    players.includes('violins') &&
    isOrchestra(
      players,
      voices.map(({ staff }) => staff),
    );
  const keys = evenly([
    ...lines.map((line): Key => {
      const { at, dur, midi, voice, isTop, loud, isLittle, asks = {} } = line;
      // (A single one of the violins has recordings of their own.)
      const as = isMany && line.isAlone && players[voice] === 'violins' ? 'violin' : players[voice];
      return {
        at,
        dur: dur * (asks.isDotted ? shareOf(asks) : asks.over || asks.isBroad ? 1 : HELD),
        over: at + dur,
        midi,
        // (In an orchestra the seats say how loud each is, and the tune goes from one to the other.)
        part: isMany ? 'other' : partOf(voice, isTop, isAlone, isSinger(as)),
        ...(as ? { as } : {}),
        ...(loud ? { loud } : {}),
        ...(isLittle ? { isLittle } : {}),
        ...(asks.isDotted ? { isDotted: true } : {}),
      };
    }),
    ...under.map((key) => {
      // (Chords that go with a tune are as loud as the tune is just then.)
      const loud = asked.lines.findLast((line) => line.at <= key.at)?.loud;
      return {
        ...key,
        over: key.at + key.dur + NO_REST,
        ...(loud ? { loud: [{ at: key.at, level: levelBy(loud, key.at) }] } : {}),
      };
    }),
  ]);
  const paced = pacing(keys, slowsOver);
  const { heads, lanes } = partsAmong(voices, players);
  const cast = heads.map((head) => players[head] ?? null);
  const names = namesOfStaves(
    heads.map((head, lane) => ({ ...voices[head]!, plays: cast[lane]! })),
  );
  const asides = heads.flatMap((head, lane) => (isAside(names[lane]!) ? [String(head)] : []));
  /** The chords under a tune have a lane behind those, and the drums the last one. */
  const chords = heads.length;
  const drums = chords + (under.length > 0 ? 1 : 0);
  const laneAt = (i: number) => (lines[i] ? lanes[lines[i].voice]! : chords);
  const placed = keys.map(({ at, dur, midi }, i) => ({
    ...{ at, dur, midi, lane: laneAt(i) },
    ...(lines[i]?.isAlone ? { isAlone: true } : {}),
  }));
  const count = strokesOf(placed);
  const struck = played(keys, {
    hasPedal: hasPedal && !isAlone,
    slowsOver,
    isExact,
    ...(isMany ? { crowds: crowdsOf(placed) } : {}),
  });
  const few = () => {
    const much = cast.map(() => 0);
    struck.forEach(({ gain, dur }, i) => {
      if (i < lines.length) much[laneAt(i)]! += gain ** 2 * dur;
    });
    const places = placesOfFew(cast, much);
    return lines.map((_, i) => {
      const its = places[laneAt(i)];
      return its && [its];
    });
  };
  const desks = isMany ? desksOf(cast, placed) : few();
  const flows = flowsOf(lines, keys, struck, paced);
  const rolled = rolledBy(
    keys.map(({ at, dur, midi }, i) => {
      const isRolled = lines[i]?.asks?.isRolled;
      return { at, dur, midi, player: laneAt(i), isRolled };
    }),
  );
  /** One key in two voices of one player is struck once, and held for as long as the longer of them. */
  const once = new Map<string, { i: number; dur: number }>();
  const keyOf = (i: number) => `${laneAt(i)} ${keys[i]!.midi} ${keys[i]!.at.toFixed(3)}`;
  const lasts = struck.map(({ dur }, i) => flows[i]?.lasts ?? dur);
  if (!isMany)
    lasts.forEach((dur, i) => {
      const before = once.get(keyOf(i));
      once.set(keyOf(i), before ? { ...before, dur: Math.max(before.dur, dur) } : { i, dur });
    });
  /** Where one note is several strokes, all but the first of them. */
  const more: SequenceEvent[] = [];
  const sings: Sings[] = [];
  const events = struck.map(({ at: written, midi, gain, as, swell }, i): SequenceEvent => {
    // How loud the page itself says, before all of it is brought to the loudness of other pieces.
    const loud = lines[i]?.loud?.[0]?.level;
    const its = once.get(keyOf(i)) ?? { i, dur: lasts[i]! };
    const flow = flows[i];
    const at = written + rolled[i]!;
    const until = written + its.dur;
    const full = gain * (flow?.isJoined && !flow.goesOver && !flow.isSung ? SIGH : 1);
    const strike = (one: Strike, k: number, all: readonly Strike[]): SequenceEvent => {
      const isLast = k === all.length - 1;
      const grown = all.length > 1 ? timesOf(levelAfter(keys[i]!, one.at)) : 1;
      return {
        at: at + one.at,
        // (The last one rings on, as the note would have.)
        dur: isLast ? until - at - one.at : one.lasts,
        midi: its.i === i ? midi + one.by : [],
        how: {
          gain: full * one.times * grown,
          ...(as ? { as, stroke: count[i]! + k } : {}),
          ...(as && loud !== undefined ? { loud } : {}),
          ...(desks[i] ? { desks: desks[i] } : {}),
          ...(flow ? { phrased: again(flow.phrased, k > 0, isLast) } : {}),
          ...(swell && all.length === 1 ? { swell } : {}),
        },
        lane: laneAt(i),
      };
    };
    const { asks = {}, isTop } = lines[i] ?? {};
    // (The uppermost note of a chord has the trill. And who trills on one tone does it without another stroke.)
    const { ornament, ...others } = asks;
    if (isSinger(as)) {
      const steps = ornament && isTop ? stepsOf(ornament, until - at) : [];
      sings.push({
        ...{ i, at, dur: until - at, key: midi, lane: laneAt(i), voice: lines[i]!.voice },
        loud: 20 * Math.log10(full / USUAL),
        ...(swell ? { swell } : {}),
        ...(steps.length > 1 ? { steps } : {}),
        ...(desks[i] ? { desks: desks[i] } : {}),
        ...(lines[i]!.word ? { word: lines[i]!.word } : {}),
        isOver: asks.over === true,
        isLittle: lines[i]!.isLittle === true,
      });
    }
    const room = (flow?.lasts ?? (paced(keys[i]!.over!) - written) * shareOf(asks)) - rolled[i]!;
    const signs = its.i !== i || isSinger(as) ? {} : isTop ? asks : others;
    const all = strikesOf(signs, room, as).map(strike);
    more.push(...all.slice(1));
    return all[0]!;
  });
  breathe(events, sings);
  // A light goes out when the note is over that is written, however long the pedal lets it ring.
  const spots: Spot[][] = Array.from({ length: drums + 1 }, () => []);
  keys.forEach(({ at, dur, midi, loud }, i) => {
    const mark = lines[i]?.mark;
    spots[laneAt(i)]!.push({
      at: struck[i]!.at + rolled[i]!,
      dur: Math.max(0.05, paced(at + dur) - struck[i]!.at - rolled[i]!),
      high: midi,
      ...(mark === undefined ? {} : { mark }),
      ...(loud ? { loud: loud.map((one) => ({ ...one, at: paced(one.at) })) } : {}),
      ...(isMany && lines[i]?.isAlone ? { isAlone: true } : {}),
    });
  });
  const used = drumsUsed([strokes.map(({ hit }) => hit)]);
  for (const { at, hit } of strokes)
    spots[drums]!.push({ at, dur: LIT, high: used.indexOf(hit.key) });
  /** From where each part is heard, and from where when one of a group plays alone. */
  const pans = Array.from({ length: drums + 1 }, () => ({
    all: new Set<number>(),
    alone: new Set<number>(),
  }));
  desks.forEach((its = [], i) => {
    const { all, alone } = pans[laneAt(i)]!;
    for (const { pan } of its) (lines[i]?.isAlone ? alone : all).add(pan);
  });
  const sitsAt = (lane: number, player: string, who: Sits['who']): Sits => {
    const { all, alone } = pans[lane]!;
    const its = [...(all.size > 0 ? all : alone)].sort((a, b) => a - b);
    return {
      ...{ player, who, pans: its.length > 0 ? its : [0] },
      ...(who === 'choir' || (isMany && GROUPS.has(who)) ? { isGroup: true } : {}),
    };
  };
  const partAt = (
    lane: number,
    { id, name, sits, role }: Pick<PiecePart, 'id' | 'name' | 'role'> & { sits: Sits },
  ): PiecePart => ({
    id,
    name,
    ...(role ? { role } : {}),
    spots: spots[lane]!.sort(byTime),
    // (Where the piano plays everything nobody has a seat, nor has what shows something another way.)
    ...(asWritten() && !asides.includes(id) ? { sits } : {}),
  });
  const owners = ownersIn(names, cast);
  const chordsBy = under[0]?.as ?? null;
  return {
    events: [...events, ...more, ...drumEvents(strokes, drums, isMany)],
    marks: lines.map(({ mark }) => mark),
    parts: [
      ...names.map((name, lane) =>
        partAt(lane, {
          ...{ id: String(heads[lane]), name, sits: sitsAt(lane, owners[lane]!, cast[lane]!) },
          // (The first one has the tune, where there are others that go with it.)
          ...(lane === 0 && drums > 1 ? { role: 'tune' } : {}),
        }),
      ),
      // (Whoever has the tune on the same instrument plays them as well.)
      ...(under.length > 0
        ? [
            partAt(chords, {
              ...{ id: CHORDS, name: 'Chords' },
              sits: sitsAt(chords, chordsBy === cast[0] ? owners[0]! : 'Chords', chordsBy),
            }),
          ]
        : []),
      ...(strokes.length > 0
        ? [
            partAt(drums, {
              ...{ id: DRUMS, name: 'Drums', role: 'drums' },
              sits: sitsAt(drums, 'Drums', 'drums'),
            }),
          ]
        : []),
    ],
    asides: asides.length < heads.length ? asides : [],
    lanes,
    players: under.length > 0 ? [...cast, chordsBy] : cast,
    hasDrums: strokes.length > 0,
    isOrchestra: isMany,
    bars: bars.map((bar) => ({ ...bar, at: paced(bar.at) })),
    words: wordsOf(lines, (i) => struck[i]!.at),
  };
}

/**
 * How loud a page wants the notes of its voices, as something to be asked: a
 * voice, from where to where a note of it is written, how many seconds a tick
 * takes, and how many ticks later than written it is played.
 */
function linesOf(voices: readonly Standing[], clock: (tick: number) => number, isTaught = false) {
  const lines = isTaught || prefs.value.loudAsWritten ? loudLines(voices) : [];
  return (voice: number, from: number, to: number, later = 0) => {
    const line = lines[voice];
    if (!line) return undefined;
    return levelsIn(line, from, to).map(({ at, level }) => ({ at: clock(at + later), level }));
  };
}

/**
 * Over how many seconds a piece slows down at its end, in ticks as it is
 * played: no more where its page says itself how it goes there.
 */
function endOf(bars: readonly Timed[], clock: (tick: number) => number): number {
  const end = bars.reduce((sum, { length }) => sum + length, 0);
  const from = end - LAST_STRETCH * TICKS_PER_QUARTER;
  let start = 0;
  for (const { length, paces = [] } of bars) {
    if (paces.some(({ at }) => start + at > from)) return 0;
    start += length;
  }
  return clock(end) - clock(from);
}

/** What the signs at a note of a page ask. A sign in its bar raises or lowers the notes that a trill goes to, as it does all others. */
function asksAt(sheet: Sheet, { bar, voice, event: e }: Place, key: SheetKey): Asks {
  const events = sheet.bars[bar]!.voices[voice]!;
  const event = events[e]!;
  return asksOf(namesOfSigns(event.signs), {
    note: event.pitches.at(-1),
    alterOf: ({ letter, octave }) =>
      events
        .slice(0, e + 1)
        .flatMap(({ grace = [], pitches }) => [...grace, ...pitches])
        .findLast((one) => one.letter === letter && one.octave === octave)?.alter ??
      signed(key).get(letter) ??
      0,
    written: shapeTicks(event.shape),
    ticks: eventTicks(event),
  });
}

/** One sounding of a note that stands on a page, in ticks. */
interface Stands<M> extends Omit<Line<M>, 'at' | 'dur' | 'loud' | 'isAlone'> {
  /** From where to where it is written, and from where on it is played. */
  from: number;
  to: number;
  at: number;
  asks: Asks;
}

const isOrgan = (one: Instrument | null) => one === 'organ';

/** What there is to know of a page besides, before its notes are played. */
interface Standards {
  voices: readonly Standing[];
  /** The words above each voice. */
  said: readonly (readonly Said[])[];
  /** When each place comes, if nobody waits anywhere. */
  steady: (place: number) => number;
  /** Where an eye stands as it is played. */
  eyes: readonly Eye[];
  /** The places at which something else is struck than its notes. */
  moves: readonly number[];
  /** All of it is played on an organ. */
  isOrgan: boolean;
  isTaught?: boolean;
}

/** A breath takes this much of the note before it, and no more than so many seconds. */
const BREATH = { share: 0.3, most: 0.25 };

/** When the notes of a page sound, and how loud, and the clock that they go by. */
function inSeconds<M>(notes: readonly Stands<M>[], page: Standards) {
  const { voices, said, steady, eyes, moves, isOrgan, isTaught } = page;
  const clock = waiting(steady, eyes, [...notes.map(({ at }) => at), ...moves], isOrgan);
  const signs = levelsOf(
    voices.map(({ loud }) => loud),
    said,
  );
  const louds = linesOf(
    voices.map((voice, v) => ({ ...voice, loud: signs[v]! })),
    clock,
    isTaught,
  );
  const alone = said.map(aloneIn);
  const lines = notes.map(({ from, to, at: place, asks, ...note }): Line<M> => {
    const at = clock(place);
    const dur = clock(place + to - from) - at;
    const loud = louds(note.voice, from, to, place - from);
    const { every, isBreathed } = asks;
    const isAlone = alone[note.voice]!.some((one) => one.from <= from && from < one.to);
    return {
      ...note,
      at,
      dur: isBreathed ? dur - Math.min(BREATH.most, BREATH.share * dur) : dur,
      asks: every ? { ...asks, every: clock(place + every) - at } : asks,
      ...(loud ? { loud } : {}),
      ...(isAlone ? { isAlone } : {}),
    };
  });
  return { lines, clock };
}

/**
 * Everything that sounds when a page is played: the notes on it, and chords
 * under a tune that has nothing else but letters. `cast` says who plays each
 * voice, where the page is a part of something larger and cannot know by
 * itself. What is only listened to for its mistakes is not played as a whole
 * piece is: no bar comes again then, nobody waits, there is no pedal, and no
 * end that slows down. And where a lesson shows what a sign does, `isTaught`,
 * it does so whatever the learner has chosen for songs, and nothing else
 * differs from note to note.
 */
export function asPlayed(
  sheet: Sheet,
  isWhole = true,
  cast?: readonly (Instrument | null)[],
  isTaught = false,
): Performance<Place> {
  const order = isWhole ? orderOf(sheet) : [...sheet.bars.keys()];
  const timed = inTime(sheet);
  const steady = clockOf(timed, order, secondsPerQuarter(sheet) / TICKS_PER_QUARTER);
  const under = sheet.voices.length > 1 ? [] : accompanySheet(sheet, order);
  const named = cast ?? playersOfSheet(sheet);
  const players = isTaught || asWritten() ? [...named] : sheet.voices.map(() => null);
  const sung = sungIn(sheet);
  const signs = loudnessOf(sheet);
  const holds = inForce(sheet);
  /** What is written in each bar, from which place on. */
  const written = sheet.bars.map((): Heard[] => []);
  for (const note of heard(sheet, 0)) written[note.place.bar]!.push(note);
  const starts: number[] = [];
  timed.reduce((start, { length }, b) => (starts[b] = start) + length, 0);
  const notes: Stands<Place>[] = [];
  const beaten: { at: number; hit: DrumHit }[] = [];
  const bars: { at: number; bar: number }[] = [];
  const waits = eyesOf(sheet);
  const eyes: Eye[] = [];
  let now = 0;
  for (const b of order) {
    bars.push({ at: now, bar: b });
    eyes.push(...waits[b]!.map(({ from, to }) => ({ from: now + from, to: now + to })));
    for (const { at, dur, over = false, midi, place, little, isLittleHeld } of written[b]!) {
      const from = at * TICKS_PER_QUARTER;
      const top = Math.max(...midi);
      const { word, joined } = sheet.bars[b]!.voices[place.voice]![place.event]!;
      const one = {
        ...{ mark: place, voice: place.voice, at: now + from - starts[b]! },
        ...{ from, to: from + dur * TICKS_PER_QUARTER },
        asks: { ...asksAt(sheet, place, holds[b]!.key), over },
        ...(little ? { little } : {}),
        ...(isLittleHeld ? { isLittleHeld } : {}),
        ...(word ? { word } : {}),
        ...(joined ? { joined } : {}),
      };
      notes.push(...midi.map((key) => ({ ...one, midi: key, isTop: key === top })));
    }
    const { length } = timed[b]!;
    for (const hit of sheet.bars[b]!.drums ?? [])
      if (hit.at < length) beaten.push({ at: now + hit.at, hit });
    now += length;
  }
  const { lines, clock } = inSeconds(notes, {
    voices: sheet.voices.map((voice, v) => ({ ...voice, loud: signs[v]! })),
    said: saidIn(sheet),
    steady,
    eyes: isWhole ? eyes : [],
    moves: [...under, ...beaten].map(({ at }) => at),
    isOrgan: named.every(isOrgan),
    isTaught,
  });
  return performed({
    lines,
    under: keysOf(under, clock),
    strokes: beaten.map(({ at, hit }) => ({ at: clock(at), hit })),
    bars: bars.map(({ at, bar }) => {
      const beat = beatTicksFor(holds[bar]!.meter);
      const beats = timed[bar]!.length / beat;
      const number = barNumber(sheet, bar);
      return { at: clock(at), number, page: bar, beats, ...inThrees(beat) };
    }),
    voices: sheet.voices.map((voice, v) => ({ ...voice, isSung: sung[v]! })),
    players,
    hasPedal: isWhole,
    isExact: isTaught,
    // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
    slowsOver:
      isWhole && beaten.length === 0
        ? endOf(
            order.map((b) => timed[b]!),
            steady,
          )
        : 0,
  });
}

/** Whether a page has drums at all. */
export const hasDrumsIn = (sheet: Sheet): boolean => sheet.bars.some((bar) => bar.drums?.length);

/** Where the notes of each voice of a song lie. */
const spansIn = (score: Score): Span[] =>
  score.voices.map(({ notes }) => spanOf(notes.map(({ midi }) => Math.round(midi))));

/** Everything that is known of a song before it is played: its score, and what its text says of each voice. */
export interface Known {
  title?: string;
  score: Score;
  said: readonly PartSaid[];
  isGuitar: boolean;
  /** The parts that were kept with it, as they stand in their own text. */
  others?: Score;
  /** The song has other bars than those parts, so that they cannot play. */
  isAlone?: boolean;
}

/** What is known of a song of the library, with everybody who plays in it. */
export function knownOf({
  title,
  score,
  instrument,
  others,
}: Pick<Song, 'score' | 'instrument' | 'others'> & { title?: string }): Known {
  const isGuitar = instrument === 'guitar';
  const own = { score, said: saidOf(score), isGuitar, ...(title ? { title } : {}) };
  if (!others) return own;
  const rest = parseScore(others.abc);
  const all = together(score, rest, others);
  return all
    ? { ...own, score: all, said: [...own.said, ...saidOf(rest)], others: rest }
    : { ...own, isAlone: true };
}

/** Who plays each voice of a song: its text says what its file said. A song for the guitar is plucked. */
export function playersOfSong({ title, score, said, isGuitar }: Known): (Instrument | null)[] {
  const isSaid = said.some(({ name, program }) => name || program !== undefined);
  const parts = said.map((one, v) => ({ ...one, staff: score.voices[v]!.staff }));
  const named = isSaid ? playersOf(parts, spansIn(score), title) : score.voices.map(() => null);
  return named.map((one) => one ?? (isGuitar ? 'guitar' : null));
}

/** The same performance so many times as fast. What swells takes as much longer, or shorter. */
export function atPace<M extends Mark>(its: Performance<M>, pace: number): Performance<M> {
  if (pace === 1) return its;
  const sooner = <T extends { at: number }>(one: T): T => ({ ...one, at: one.at / pace });
  /** The notes of one breath stay together. */
  const breaths = new Map<Breath, Breath>();
  const stretch = ({ breath, from, to }: Stretch): Stretch => {
    if (!breaths.has(breath)) breaths.set(breath, atPaceOf(breath, pace));
    return { breath: breaths.get(breath)!, from: from / pace, to: to / pace };
  };
  const spot = <T extends Spot>(one: T): T => ({
    ...sooner(one),
    dur: one.dur / pace,
    ...(one.loud ? { loud: one.loud.map(sooner) } : {}),
  });
  return {
    ...its,
    events: its.events.map(({ how, ...event }) => ({
      ...sooner(event),
      dur: event.dur / pace,
      ...(how
        ? {
            how: {
              ...how,
              ...(how.swell ? { swell: how.swell.map(sooner) } : {}),
              ...(how.sung ? { sung: stretch(how.sung) } : {}),
            },
          }
        : {}),
    })),
    parts: its.parts.map((part) => ({ ...part, spots: part.spots.map(spot) })),
    bars: its.bars.map(sooner),
    words: its.words.map(spot),
  };
}

/**
 * The same for a song of the library, in the order in which its bars are played. Behind somebody who
 * sings a part of it the others keep it steady to the end.
 */
export function songAsPlayed(known: Known, isSteady = false): Performance<number> {
  const { score, said, isGuitar } = known;
  // (Whoever sings a part of it does so at one speed, and waits for nobody.)
  const timed = isSteady
    ? score.bars.map(({ lengthTicks: length }) => ({ length }))
    : barsInTime(score);
  const steady = clockOf(timed, score.playOrder, ticksToSeconds(score, 1));
  const named = playersOfSong(known);
  const players = asWritten() ? named : score.voices.map(() => null);
  const all = score.voices.flatMap((_, voice) =>
    performAllNotes(score, voice).map((one) => ({ ...one, voice })),
  );
  const tops = new Map<string, number>();
  for (const { startTick, voice, note } of all) {
    const name = `${voice}@${startTick}`;
    tops.set(name, Math.max(tops.get(name) ?? 0, note.midi));
  }
  const beaten = performDrums(score);
  const touches = score.voices.length > 1 ? [] : accompanyScore(score);
  const { lines, clock } = inSeconds(
    all.map(({ startTick, voice, note }): Stands<number> => ({
      ...{
        mark: note.startChar,
        voice,
        at: startTick,
        from: note.startTick,
        to: note.startTick + note.durTicks,
      },
      midi: Math.round(note.midi),
      isTop: tops.get(`${voice}@${startTick}`) === note.midi,
      asks: note.asks ?? {},
      ...(note.little ? { little: note.little.map(Math.round) } : {}),
      ...(note.isLittleHeld ? { isLittleHeld: true } : {}),
      ...(note.lyric ? { word: note.lyric } : {}),
      ...(note.lyricContinues ? { joined: true } : {}),
    })),
    {
      voices: score.voices.map((voice, v) => ({ ...voice, name: said[v]!.name })),
      said: score.voices.map(({ says }) => says),
      steady,
      eyes: isSteady ? [] : performEyes(score),
      moves: [...touches.map(({ at }) => at), ...beaten.map(({ startTick }) => startTick)],
      isOrgan: named.every(isOrgan),
    },
  );
  // (The chords under a tune for the guitar are the same guitar's.)
  const under = keysOf(touches, clock).map((key) =>
    isGuitar && asWritten() ? { ...key, as: 'guitar' as const } : key,
  );
  const sung = sungAmong(said, spansIn(score));
  let start = 0;
  const bars = score.playOrder.map((page): PieceBar => {
    const { number, lengthTicks } = score.bars[page]!;
    const at = clock(start);
    start += lengthTicks;
    return { at, number, page, beats: lengthTicks / score.beatTicks, ...inThrees(score.beatTicks) };
  });
  return performed({
    lines,
    under,
    strokes: beaten.map(({ startTick, hit }) => ({ at: clock(startTick), hit })),
    bars,
    voices: score.voices.map(({ clef, staff, brace }, v) => ({
      clef,
      staff,
      ...said[v]!,
      isSung: sung[v]!,
      ...(brace === undefined ? {} : { brace }),
    })),
    players,
    hasPedal: !isGuitar,
    // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
    slowsOver:
      beaten.length === 0 && !isSteady
        ? endOf(
            score.playOrder.map((index) => timed[index]!),
            steady,
          )
        : 0,
  });
}

/** Fingers let go a little before the next note. */
const HELD = 0.94;
/** The chords under a tune stand on no page: a gap as short as this between two of them, in seconds, is no rest. */
const NO_REST = 0.3;

/** Of several notes that are struck together in the voice of the tune the highest is the tune. And whoever sings has one, in a trio each of the three. */
const partOf = (voice: number, isTop: boolean, isAlone: boolean, isSung: boolean): Part =>
  (voice > 0 && !isSung) || !isTop ? 'other' : isAlone ? 'alone' : 'tune';

const keysOf = (touches: readonly Touch[], clock: (tick: number) => number): Key[] =>
  touches.flatMap(({ at, dur, midi, isLow }) =>
    midi.map((one) => ({
      at: clock(at),
      dur: clock(at + dur) - clock(at),
      midi: one,
      part: isLow ? ('low' as const) : ('chord' as const),
    })),
  );

// ---- as a piece for the bar at the bottom of the page -------------------------------------

/** What a performance needs besides to be a piece. */
interface About extends Pick<Piece, 'name' | 'title' | 'home' | 'onSwitch' | 'seats' | 'onSeats'> {
  /** Who rests in it, as the learner left it. Null where nobody has been switched off or on yet. */
  silent?: () => readonly string[] | null;
  /** What stands in for the piano until that is there. */
  voice?: 'keys' | 'pluck';
}

/** A bar begins this much before its first note: no hand is exact, and none of its notes is to be missed. */
const EARLY = 0.02;
/** A performance as something that can be played from any place, with a switch for each part. */
export function pieceOf(performance: Performance<Mark>, about: About): Piece {
  const { events, parts, players, hasDrums, isOrchestra: isMany, bars, words } = performance;
  const { asides } = performance;
  const { voice = 'keys', ...rest } = about;
  const seconds = lengthOf(events);
  const laneOf = new Map(parts.map(({ id }, lane) => [id, lane]));
  const drums = laneOf.get(DRUMS);
  const [into, times] = isMany
    ? ([stageInHall, MANY] as const)
    : hasDrums
      ? ([stageWithDrums, BESIDE_DRUMS] as const)
      : ([stage, 1] as const);
  const manners = mannersIn(events.map(({ how }) => how ?? {}));
  const begin = beginLanes({
    events,
    laneOf,
    seconds,
    whenReady: (isHeard, start) => {
      /** The sounds that are on their way are waited for, unless nobody would hear them. */
      const wanted = players.filter((_, lane) => isHeard(lane));
      return withInstruments(
        wanted.length > 0 ? wanted : [null],
        () => {
          // Whoever is silent may be switched on in a moment.
          for (const one of players) if (one) void fetchInstrument(one).catch(() => undefined);
          // (A hall takes a moment to be built, and the first note is not to wait for it.)
          into();
          return start();
        },
        drums !== undefined && isHeard(drums) ? DRUM_KIT : undefined,
        manners,
      );
    },
    wants: (lane) => wantNow(lane === drums ? DRUM_KIT : (players[lane] ?? null)),
    ...{ into, around: () => wallsAt(times), isInHall: isMany },
    ...(about.seats ? { seats: about.seats } : {}),
    voice,
  });
  return {
    ...rest,
    silent: () => about.silent?.() ?? asides,
    parts,
    bars: bars.map((bar) => ({ ...bar, at: Math.max(0, bar.at - EARLY) })),
    seconds,
    ...(words.length > 0 ? { words } : {}),
    begin,
  };
}

/** A page as a piece. `cast` says who plays each voice where the page is a part of something larger. */
export const pieceOfSheet = (
  sheet: Sheet,
  about: About,
  how: { isWhole?: boolean; cast?: readonly (Instrument | null)[] } = {},
): Piece => pieceOf(asPlayed(sheet, how.isWhole, how.cast), about);

/** The part of that piece to which a voice of the page belongs, by its name in the player. */
export function partOfVoice(sheet: Sheet, voice: number): string {
  const players = prefs.value.ownSounds ? playersOfSheet(sheet) : sheet.voices.map(() => null);
  const { heads, lanes } = partsAmong(sheet.voices, players);
  return String(heads[lanes[voice]!]);
}

/**
 * Who rests in a song, as the learner left it (see `resting` among the preferences): the names of
 * its parts. Null where nobody has been switched off or on yet.
 */
export function restingIn(songId: string): string[] | null {
  const kept: unknown = prefs.value.resting?.[songId];
  return Array.isArray(kept) ? kept.map(String) : null;
}

/** Keeps it. Null: it is forgotten. */
export function keepResting(songId: string, silent: readonly string[] | null): void {
  const { [songId]: _gone, ...others } = prefs.value.resting ?? {};
  // (The voices of a song are kept as numbers since the first version that had switches.)
  const kept = silent?.map((id) => (/^\d+$/.test(id) ? Number(id) : id));
  void savePrefs({ resting: kept ? { ...others, [songId]: kept } : others });
}

/** Who sits elsewhere on the stage of a song than in their own seat (see `seats` among the preferences). */
export const seatsIn = (songId: string, parts: readonly PiecePart[]): Seats =>
  seatsFrom(parts, prefs.value.seats?.[songId] ?? {});

/** Keeps it. */
export function keepSeats(songId: string, seats: KeptSeats): void {
  const { [songId]: _gone, ...others } = prefs.value.seats ?? {};
  const isAny = Object.keys(seats).length > 0;
  void savePrefs({ seats: isAny ? { ...others, [songId]: seats } : others });
}

/** What a song of the library is called among the pieces. */
export const pieceNameOf = (songId: string): string => `song ${songId}`;

/** A song of the library as a piece, in which those rest whom the learner has switched off before, and everybody sits where they were put. */
export function pieceOfSong(song: Song, known = knownOf(song), pace = 1): Piece {
  const performance = atPace(songAsPlayed(known), pace);
  const { parts } = performance;
  return pieceOf(performance, {
    name: pieceNameOf(song.id),
    title: song.title,
    home: `song/${song.id}`,
    voice: known.isGuitar ? 'pluck' : 'keys',
    silent: () => restingIn(song.id),
    onSwitch: (silent) => keepResting(song.id, silent),
    seats: () => seatsIn(song.id, parts),
    onSeats: (seats) => keepSeats(song.id, keptOf(parts, seats)),
  });
}
