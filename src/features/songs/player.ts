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
import { BESIDE_DRUMS, MANY, stage, stageInHall, stageWithDrums } from '../../audio/stage';
import { drumsUsed, isSkin, type DrumHit } from '../../engine/drums/kit';
import type { Mark, Piece, PieceBar, PiecePart, Spot, SungSpot } from '../../engine/player/piece';
import { accompanyScore, accompanySheet, type Touch } from '../../engine/score/accompany';
import type { Place } from '../../engine/score/edit';
import { heard } from '../../engine/score/pen';
import {
  evened,
  levelBy,
  levelsIn,
  loudLines,
  type Level,
  type Standing,
} from '../../engine/score/loudness';
import { littleNotes } from '../../engine/score/little';
import { clockOf, type Timed } from '../../engine/score/pace';
import { pacing, played, type Key, type Part } from '../../engine/score/playing';
import {
  CALLED,
  isOrchestra,
  playersOf,
  spanOf,
  sungAmong,
  type Instrument,
  type Span,
} from '../../engine/score/players';
import { lengthOf } from '../../engine/score/resume';
import { desksOf, strokesOf } from '../../engine/score/seats';
import {
  barsInTime,
  beatTicksFor,
  parseScore,
  performAllNotes,
  performDrums,
  TICKS_PER_QUARTER,
  ticksToSeconds,
  type Score,
} from '../../engine/score/score';
import {
  barLength,
  barNumber,
  inForce,
  inTime,
  loudnessOf,
  type Sheet,
} from '../../engine/score/sheet';
import type { Song } from '../../engine/songs/library';
import { saidOf, together, UNPRINTED } from '../../engine/songs/whole';

/** Beats a minute for a page that does not say. */
const USUAL_TEMPO = 96;

/** Seconds that a quarter note takes. */
export function secondsPerQuarter(sheet: Sheet): number {
  const beat = beatTicksFor(sheet.meter) / TICKS_PER_QUARTER;
  return 60 / (sheet.tempo ?? USUAL_TEMPO) / beat;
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
  /** What its file calls it, and whether that is somebody who sings. */
  name?: string;
  isSung?: boolean;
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

/** Where the notes of each voice of a page lie. */
function spansOf(sheet: Sheet): Span[] {
  const keys: number[][] = sheet.voices.map(() => []);
  for (const { midi, place } of heard(sheet, 0)) keys[place.voice]?.push(...midi);
  return keys.map(spanOf);
}

/** Who plays each voice of a page, by what its file said of it and how high it lies. */
export function playersOfSheet(sheet: Sheet): (Instrument | null)[] {
  if (!sheet.voices.some(({ name, program }) => name || program !== undefined))
    return sheet.voices.map(() => null);
  return playersOf(sheet.voices, spansOf(sheet), sheet.title);
}

/** Which voices of a page are sung. */
export const sungIn = (sheet: Sheet): boolean[] => sungAmong(sheet.voices, spansOf(sheet));

/** The instruments among them, each once. */
export const instrumentsOf = (players: readonly (Instrument | null)[]): Instrument[] => [
  ...new Set(players.filter((one) => one !== null)),
];

/** Who is heard when a piece plays, in words: "the flute, the cello, the piano and the drums". */
export function heardIn(players: readonly (Instrument | null)[], hasDrums = false): string {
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
  isLittle?: boolean;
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
}

export interface Performance<M> {
  /** The notes come first, in the order of `marks`, and the little ones behind the others, then the chords under them, then the drums. */
  events: SequenceEvent[];
  marks: (M | undefined)[];
  /** What each lane of the events is. */
  parts: PiecePart[];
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

/** Has a page played: everything that sounds, and what each part of it does. */
function performed<M extends Mark>(asked: Asked<M>): Performance<M> {
  const { under, strokes, bars, voices, players, hasPedal, slowsOver } = asked;
  const lines = withLittle(asked.lines);
  const isAlone = players.length === 1 && under.length === 0;
  const isMany =
    players.includes('violins') &&
    isOrchestra(
      players,
      voices.map(({ staff }) => staff),
    );
  const keys = evenly([
    ...lines.map(({ at, dur, midi, voice, isTop, loud, isLittle }) => ({
      at,
      dur: dur * HELD,
      over: at + dur,
      midi,
      // (In an orchestra the seats say how loud each is, and the tune goes from one to the other.)
      part: isMany ? ('other' as const) : partOf(voice, isTop, isAlone),
      ...(players[voice] ? { as: players[voice] } : {}),
      ...(loud ? { loud } : {}),
      ...(isLittle ? { isLittle } : {}),
    })),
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
  const struck = played(keys, { hasPedal: hasPedal && !isAlone, slowsOver });
  const paced = pacing(keys, slowsOver);
  // Two voices on one staff that the same player plays are one part: nobody switches off half a hand.
  const heads: number[] = [];
  const lanes = voices.map(({ staff }, v) => {
    const lane = heads.findIndex(
      (head) => voices[head]!.staff === staff && players[head] === players[v],
    );
    return lane >= 0 ? lane : heads.push(v) - 1;
  });
  const cast = heads.map((head) => players[head] ?? null);
  const names = namesFor(
    heads.map((head) => voices[head]!),
    cast,
  );
  /** The chords under a tune have a lane behind those, and the drums the last one. */
  const chords = heads.length;
  const drums = chords + (under.length > 0 ? 1 : 0);
  const laneAt = (i: number) => (lines[i] ? lanes[lines[i].voice]! : chords);
  const placed = keys.map(({ at, midi }, i) => ({ at, midi, lane: laneAt(i) }));
  const desks = isMany ? desksOf(cast, placed) : [];
  const count = strokesOf(placed);
  /** One key in two voices of one player is struck once, and held for as long as the longer of them. */
  const once = new Map<string, { i: number; dur: number }>();
  const keyOf = (i: number) => `${laneAt(i)} ${keys[i]!.midi} ${keys[i]!.at.toFixed(3)}`;
  if (!isMany)
    struck.forEach(({ dur }, i) => {
      const before = once.get(keyOf(i));
      once.set(keyOf(i), before ? { ...before, dur: Math.max(before.dur, dur) } : { i, dur });
    });
  const events: SequenceEvent[] = struck.map(({ at, dur, midi, gain, as, swell }, i) => {
    // How loud the page itself says, before all of it is brought to the loudness of other pieces.
    const loud = lines[i]?.loud?.[0]?.level;
    const its = once.get(keyOf(i)) ?? { i, dur };
    return {
      at,
      dur: its.dur,
      midi: its.i === i ? midi : [],
      how: {
        gain,
        ...(as ? { as, stroke: count[i]! } : {}),
        ...(as && loud !== undefined ? { loud } : {}),
        ...(desks[i] ? { desks: desks[i] } : {}),
        ...(swell ? { swell } : {}),
      },
      lane: laneAt(i),
    };
  });
  // A light goes out when the note is over that is written, however long the pedal lets it ring.
  const spots: Spot[][] = Array.from({ length: drums + 1 }, () => []);
  keys.forEach(({ at, dur, midi, loud }, i) => {
    const mark = lines[i]?.mark;
    spots[laneAt(i)]!.push({
      at: struck[i]!.at,
      dur: Math.max(0.05, paced(at + dur) - struck[i]!.at),
      high: midi,
      ...(mark === undefined ? {} : { mark }),
      ...(loud ? { loud: loud.map((one) => ({ ...one, at: paced(one.at) })) } : {}),
    });
  });
  const used = drumsUsed([strokes.map(({ hit }) => hit)]);
  for (const { at, hit } of strokes)
    spots[drums]!.push({ at, dur: LIT, high: used.indexOf(hit.key) });
  const partAt = (lane: number, id: string, name: string, role?: PiecePart['role']): PiecePart => ({
    id,
    name,
    ...(role ? { role } : {}),
    spots: spots[lane]!.sort(byTime),
  });
  return {
    events: [...events, ...drumEvents(strokes, drums, isMany)],
    marks: lines.map(({ mark }) => mark),
    parts: [
      // (The first one has the tune, where there are others that go with it.)
      ...names.map((name, lane) =>
        partAt(lane, String(heads[lane]), name, lane === 0 && drums > 1 ? 'tune' : undefined),
      ),
      ...(under.length > 0 ? [partAt(chords, CHORDS, 'Chords')] : []),
      ...(strokes.length > 0 ? [partAt(drums, DRUMS, 'Drums', 'drums')] : []),
    ],
    lanes,
    players: under.length > 0 ? [...cast, under[0]!.as ?? null] : cast,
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
function linesOf(voices: readonly Standing[], clock: (tick: number) => number) {
  const lines = prefs.value.loudAsWritten ? loudLines(voices) : [];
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

/**
 * Everything that sounds when a page is played: the notes on it, and chords
 * under a tune that has nothing else but letters. `cast` says who plays each
 * voice, where the page is a part of something larger and cannot know by
 * itself. What is only listened to for its mistakes is not played as a whole
 * piece is: no pedal then, and no end that slows down.
 */
export function asPlayed(
  sheet: Sheet,
  isWhole = true,
  cast?: readonly (Instrument | null)[],
): Performance<Place> {
  const timed = inTime(sheet);
  const clock = clockOf(timed, [...timed.keys()], secondsPerQuarter(sheet) / TICKS_PER_QUARTER);
  const under = sheet.voices.length > 1 ? [] : accompanySheet(sheet);
  const players = asWritten() ? [...(cast ?? playersOfSheet(sheet))] : sheet.voices.map(() => null);
  const sung = sungIn(sheet);
  const signs = loudnessOf(sheet);
  const louds = linesOf(
    sheet.voices.map((voice, v) => ({ ...voice, loud: signs[v]! })),
    clock,
  );
  const lines = heard(sheet, 0).flatMap(({ midi, at, dur, place, little }): Line<Place>[] => {
    const top = Math.max(...midi);
    const { word, joined } = sheet.bars[place.bar]?.voices[place.voice]?.[place.event] ?? {};
    const from = at * TICKS_PER_QUARTER;
    const to = from + dur * TICKS_PER_QUARTER;
    const loud = louds(place.voice, from, to);
    return midi.map((one) => ({
      mark: place,
      voice: place.voice,
      at: clock(from),
      dur: clock(to) - clock(from),
      midi: one,
      isTop: one === top,
      ...(little ? { little } : {}),
      ...(loud ? { loud } : {}),
      ...(word ? { word } : {}),
      ...(joined ? { joined } : {}),
    }));
  });
  const strokes: Beaten[] = [];
  const bars: PieceBar[] = [];
  const holds = inForce(sheet);
  let start = 0;
  sheet.bars.forEach((bar, b) => {
    const length = barLength(bar);
    const beat = beatTicksFor(holds[b]!.meter);
    const number = barNumber(sheet, b);
    bars.push({ at: clock(start), number, beats: length / beat, ...inThrees(beat) });
    for (const hit of bar.drums ?? [])
      if (hit.at < length) strokes.push({ at: clock(start + hit.at), hit });
    start += length;
  });
  return performed({
    lines,
    under: keysOf(under, clock),
    strokes,
    bars,
    voices: sheet.voices.map((voice, v) => ({ ...voice, isSung: sung[v]! })),
    players,
    hasPedal: isWhole,
    // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
    slowsOver: isWhole && strokes.length === 0 ? endOf(timed, clock) : 0,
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
  said: readonly { name: string; program?: number }[];
  isGuitar: boolean;
  /** The song has other bars than the parts that were kept with it, so that those cannot play. */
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
    ? { ...own, score: all, said: [...own.said, ...saidOf(rest)] }
    : { ...own, isAlone: true };
}

/** Who plays each voice of a song: its text says what its file said. A song for the guitar is plucked. */
export function playersOfSong({ title, score, said, isGuitar }: Known): (Instrument | null)[] {
  const isSaid = said.some(({ name, program }) => name || program !== undefined);
  const parts = said.map((one, v) => ({ ...one, staff: score.voices[v]!.staff }));
  const named = isSaid ? playersOf(parts, spansIn(score), title) : score.voices.map(() => null);
  return named.map((one) => one ?? (isGuitar ? 'guitar' : null));
}

/**
 * What each part is called, where somebody chooses who plays. Files name their
 * parts in the language of whoever typed them, "fagotti" or "corni_first", so
 * where it is known who plays the app says it in its own word, unless the name
 * has that word in it, "Violin II", or is a singer's. Who plays for a saxophone
 * is said beside its name. Two staves of one instrument are told apart by where
 * they lie.
 */
function namesFor(voices: readonly VoiceSeen[], players: readonly (Instrument | null)[]): string[] {
  const plain = voices.map(({ name, isSung: sings }, v) => {
    // ("ViolinI", "TenorStaff": a file's names are often written for a program.)
    const own = (name ?? '')
      .replaceAll('_', ' ')
      .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
      .replace(/ ?staff$/i, '')
      .trim();
    const sound = players[v] ? CALLED[players[v]] : 'piano';
    const word = players[v] === 'violins' ? 'violin' : sound;
    const isKept = own && (!players[v] || sings || own.toLowerCase().includes(word));
    const called = players[v] && /sax/i.test(own) ? `${own} (${sound})` : isKept ? own : sound;
    return called.charAt(0).toUpperCase() + called.slice(1);
  });
  return plain.map((name, v) => {
    const same = plain.flatMap((other, at) => (other === name ? [at] : []));
    if (same.length === 1) return name;
    if (same.length > 2) return `${name} ${same.indexOf(v) + 1}`;
    const low = same.filter((at) => voices[at]!.clef === 'bass');
    // (Of two guitars, which both stand in the treble, neither is the upper one.)
    if (low.length !== 1 && players[v]) return `${name} ${same.indexOf(v) + 1}`;
    const isLower = low.length === 1 ? low[0] === v : same[1] === v;
    return `${name}, ${isLower ? 'lower' : 'upper'} staff`;
  });
}

/** The same performance so many times as fast. What swells takes as much longer, or shorter. */
export function atPace<M extends Mark>(its: Performance<M>, pace: number): Performance<M> {
  if (pace === 1) return its;
  const sooner = <T extends { at: number }>(one: T): T => ({ ...one, at: one.at / pace });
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
      ...(how ? { how: how.swell ? { ...how, swell: how.swell.map(sooner) } : how } : {}),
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
  // (Whoever sings a part of it does so at one speed.)
  const timed = isSteady
    ? score.bars.map(({ lengthTicks: length }) => ({ length }))
    : barsInTime(score);
  const clock = clockOf(timed, score.playOrder, ticksToSeconds(score, 1));
  const players = asWritten() ? playersOfSong(known) : score.voices.map(() => null);
  const all = score.voices.flatMap((_, voice) =>
    performAllNotes(score, voice).map((one) => ({ ...one, voice })),
  );
  const louds = linesOf(
    score.voices.map((voice, v) => ({ ...voice, name: said[v]!.name })),
    clock,
  );
  const tops = new Map<string, number>();
  for (const { startTick, voice, note } of all) {
    const name = `${voice}@${startTick}`;
    tops.set(name, Math.max(tops.get(name) ?? 0, note.midi));
  }
  const strokes = performDrums(score).map(({ startTick, hit }) => ({ at: clock(startTick), hit }));
  // (The chords under a tune for the guitar are the same guitar's.)
  const under = keysOf(score.voices.length > 1 ? [] : accompanyScore(score), clock).map((key) =>
    isGuitar && asWritten() ? { ...key, as: 'guitar' as const } : key,
  );
  const sung = sungAmong(said, spansIn(score));
  let start = 0;
  const bars = score.playOrder.map((index): PieceBar => {
    const { number, lengthTicks } = score.bars[index]!;
    const at = clock(start);
    start += lengthTicks;
    return { at, number, beats: lengthTicks / score.beatTicks, ...inThrees(score.beatTicks) };
  });
  return performed({
    lines: all.map(({ startTick, voice, note }) => {
      const from = note.startTick;
      const loud = louds(voice, from, from + note.durTicks, startTick - from);
      return {
        ...(note.startChar === UNPRINTED ? {} : { mark: note.startChar }),
        voice,
        at: clock(startTick),
        dur: clock(startTick + note.durTicks) - clock(startTick),
        midi: Math.round(note.midi),
        isTop: tops.get(`${voice}@${startTick}`) === note.midi,
        ...(note.little ? { little: note.little.map(Math.round) } : {}),
        ...(loud ? { loud } : {}),
        ...(note.lyric ? { word: note.lyric } : {}),
        ...(note.lyricContinues ? { joined: true } : {}),
      };
    }),
    under,
    strokes,
    bars,
    voices: score.voices.map(({ clef, staff }, v) => ({
      clef,
      staff,
      name: said[v]!.name,
      isSung: sung[v]!,
    })),
    players,
    hasPedal: !isGuitar,
    // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
    slowsOver:
      strokes.length === 0 && !isSteady
        ? endOf(
            score.playOrder.map((index) => timed[index]!),
            clock,
          )
        : 0,
  });
}

/** Fingers let go a little before the next note. */
const HELD = 0.94;
/** The chords under a tune stand on no page: a gap as short as this between two of them, in seconds, is no rest. */
const NO_REST = 0.3;

/** Of several notes that are struck together in the voice of the tune the highest is the tune. */
const partOf = (voice: number, isTop: boolean, isAlone: boolean): Part =>
  voice > 0 || !isTop ? 'other' : isAlone ? 'alone' : 'tune';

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
interface About extends Pick<Piece, 'name' | 'title' | 'home' | 'silent' | 'onSwitch'> {
  /** What stands in for the piano until that is there. */
  voice?: 'keys' | 'pluck';
}

/** A bar begins this much before its first note: no hand is exact, and none of its notes is to be missed. */
const EARLY = 0.02;
/** A performance as something that can be played from any place, with a switch for each part. */
export function pieceOf(performance: Performance<Mark>, about: About): Piece {
  const { events, parts, players, hasDrums, isOrchestra: isMany, bars, words } = performance;
  const { voice = 'keys', ...rest } = about;
  const seconds = lengthOf(events);
  const laneOf = new Map(parts.map(({ id }, lane) => [id, lane]));
  const drums = laneOf.get(DRUMS);
  const into = isMany ? stageInHall : hasDrums ? stageWithDrums : stage;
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
    into,
    voice,
  });
  return {
    ...rest,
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

/** Who rests in a song, as the learner left it (see `resting` among the preferences): the names of its parts. */
export function restingIn(songId: string): string[] {
  const kept: unknown = prefs.value.resting?.[songId];
  return Array.isArray(kept) ? kept.map(String) : [];
}

export function keepResting(songId: string, silent: readonly string[]): void {
  const { [songId]: _gone, ...others } = prefs.value.resting ?? {};
  // (The voices of a song are kept as numbers since the first version that had switches.)
  const kept = silent.map((id) => (/^\d+$/.test(id) ? Number(id) : id));
  void savePrefs({ resting: kept.length > 0 ? { ...others, [songId]: kept } : others });
}

/** What a song of the library is called among the pieces. */
export const pieceNameOf = (songId: string): string => `song ${songId}`;

/** A song of the library as a piece, with those of its parts silent that the learner has switched off before. */
export function pieceOfSong(song: Song, known = knownOf(song), pace = 1): Piece {
  return pieceOf(atPace(songAsPlayed(known), pace), {
    name: pieceNameOf(song.id),
    title: song.title,
    home: `song/${song.id}`,
    voice: known.isGuitar ? 'pluck' : 'keys',
    silent: () => restingIn(song.id),
    onSwitch: (silent) => keepResting(song.id, silent),
  });
}
