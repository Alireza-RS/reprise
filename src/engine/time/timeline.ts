// Lays a passage out in time: when each note should start at a given tempo.
//
// Written music gives lengths in beats. A tempo turns beats into seconds
// (one beat lasts 60 / tempo seconds), so every note gets an exact moment,
// counted from the bar line where the passage begins. A count-in of a full bar
// (or of more, if the learner wants more) comes before that bar line.

import { rhythmAbc } from '../../content/rhythms';
import type { DrumHit } from '../drums/kit';
import type { Chord } from '../music/chords';
import { noteName } from '../music/notes';
import { rules } from '../rules';
import { chordAt, parseScore, type Score, type ScoreBar } from '../score/score';
import { TICKS_PER_QUARTER } from '../score/ticks';

export interface Onset {
  /** When the note starts, in milliseconds from the passage's first bar line. */
  ms: number;
  /** The same moment in beats. */
  beat: number;
  /** How long the note lasts, in beats. */
  beats: number;
  /** The pitch to play, or null when only the rhythm is asked for. */
  midi: number | null;
  /** What that note is called in the tune, such as "B♭4". */
  name?: string;
  /** Written bar number, and where the note starts in the tune's text (for marking the notation). */
  bar: number;
  startChar: number;
  /** Length in beats of the note before this one, or 0 for the first note or after a rest. */
  previousBeats: number;
  /** The little notes before it. */
  little?: readonly number[];
}

export interface ChordSpot {
  ms: number;
  beat: number;
  symbol: string;
  chord: Chord;
  bar: number;
}

export interface Timeline {
  bpm: number;
  beatsPerBar: number;
  /** Length of one beat in milliseconds. */
  beatMs: number;
  /** Clicks to a beat: more than one where a beat is too long to be felt as one. */
  clicksPerBeat: number;
  /** Beats of count-in before the passage: whole bars. */
  countInBeats: number;
  /** Length of the passage in beats, from its first bar line to its last. */
  beats: number;
  lengthMs: number;
  /** Whether it stands in a key with flats, so that keys are named by them. */
  hasFlats?: boolean;
  onsets: Onset[];
  /** Where the chord changes, when the passage has chord symbols. A chord that simply carries on is not listed again. */
  chords: ChordSpot[];
}

/** One beat in milliseconds at a tempo. */
export function beatMs(bpm: number): number {
  return 60_000 / bpm;
}

/** With more than this between two clicks, in milliseconds, nobody feels a beat any more: the next one comes as a surprise. */
const WIDEST = 1500;

/**
 * How many clicks a beat gets. One, as long as that is quick enough to be felt. A slower beat is
 * counted in the parts it falls into: halves and quarters, or, where it is a dotted note, thirds
 * and sixths.
 */
export function clicksPerBeat(bpm: number, beatTicks: number): number {
  const isDotted = !Number.isInteger(Math.log2(beatTicks / TICKS_PER_QUARTER));
  let clicks = 1;
  while (beatMs(bpm) / clicks > WIDEST) clicks *= clicks === 1 && isDotted ? 3 : 2;
  return clicks;
}

const barsBetween = (score: Score, fromBar: number, toBar: number) =>
  score.bars.filter((b) => b.number >= fromBar && b.number <= toBar);

/**
 * The tick a passage is counted from. A short opening bar is a pickup: its
 * notes lead into bar 1, and stand at the end of a bar that is a full one.
 */
export const originOf = (first: ScoreBar): number =>
  first.startTick - Math.max(0, first.nominalTicks - first.lengthTicks);

/** The strokes on the drums in the written bars `fromBar` to `toBar`, in milliseconds from where the passage is counted from. */
export function passageDrums(
  score: Score,
  fromBar: number,
  toBar: number,
  bpm: number,
): { ms: number; hit: DrumHit }[] {
  const { drums } = score;
  const bars = barsBetween(score, fromBar, toBar);
  if (!drums || !bars[0]) return [];
  const origin = originOf(bars[0]);
  const per = beatMs(bpm);
  return bars.flatMap((bar) =>
    (drums[score.bars.indexOf(bar)] ?? [])
      .filter(({ at }) => at < bar.lengthTicks)
      .map((hit) => ({ ms: ((bar.startTick + hit.at - origin) / score.beatTicks) * per, hit })),
  );
}

/** The moments at which the bars of a passage begin, in milliseconds from its first bar line. */
export function barStarts(score: Score, fromBar: number, toBar: number, bpm: number): number[] {
  const bars = barsBetween(score, fromBar, toBar);
  return bars.map((bar, i) =>
    i === 0 ? 0 : ((bar.startTick - originOf(bars[0]!)) / score.beatTicks) * beatMs(bpm),
  );
}

/**
 * The written bars `fromBar` to `toBar` of a tune, laid out at a tempo.
 * A pickup bar is padded at the front so that its notes fall at the end of
 * a full bar, where they are counted.
 */
export function passageTimeline(
  score: Score,
  fromBar: number,
  toBar: number,
  bpm: number,
  options: { pitched?: boolean } = {},
): Timeline {
  const pitched = options.pitched !== false;
  const bars = barsBetween(score, fromBar, toBar);
  const first = bars[0];
  const last = bars[bars.length - 1];
  const per = beatMs(bpm);
  const beatsPerBar = score.barTicks / score.beatTicks;
  const time = {
    bpm,
    beatsPerBar,
    beatMs: per,
    clicksPerBeat: clicksPerBeat(bpm, score.beatTicks),
    countInBeats: beatsPerBar * rules().countInBars,
  };
  if (!first || !last) {
    return {
      ...time,
      beats: 0,
      lengthMs: 0,
      onsets: [],
      chords: [],
    };
  }
  const origin = originOf(first);
  const endTick = last.startTick + last.lengthTicks;
  const toBeats = (tick: number) => (tick - origin) / score.beatTicks;

  const notes = score.melody.filter((n) => n.bar >= fromBar && n.bar <= toBar);
  const onsets: Onset[] = notes.map((n, i) => {
    const before = notes[i - 1];
    const follows = !!before && before.startTick + before.durTicks === n.startTick;
    return {
      ms: toBeats(n.startTick) * per,
      beat: toBeats(n.startTick),
      beats: n.durTicks / score.beatTicks,
      midi: pitched ? Math.round(n.midi) : null,
      ...(pitched ? { name: noteName(n.spelled) } : {}),
      bar: n.bar,
      startChar: n.startChar,
      previousBeats: follows ? before.durTicks / score.beatTicks : 0,
      ...(pitched && n.little ? { little: n.little } : {}),
    };
  });

  // The chord already sounding when the passage begins counts as its first chord.
  const carried = chordAt(score, first.startTick);
  const symbols = [
    ...(carried && carried.startTick < first.startTick
      ? [{ ...carried, startTick: first.startTick, bar: first.number }]
      : []),
    ...score.chordSymbols.filter((c) => c.startTick >= first.startTick && c.startTick < endTick),
  ];
  const chords: ChordSpot[] = [];
  for (const c of symbols) {
    if (chords[chords.length - 1]?.chord.symbol === c.chord.symbol) continue;
    chords.push({
      ms: toBeats(c.startTick) * per,
      beat: toBeats(c.startTick),
      symbol: c.symbol,
      chord: c.chord,
      bar: c.bar,
    });
  }

  const beats = toBeats(endTick);
  return {
    ...time,
    beats,
    lengthMs: beats * per,
    hasFlats: score.signature < 0,
    onsets,
    chords,
  };
}

const patternScores = new Map<string, Score>();

/** A two-bar rhythm pattern (see content/rhythms) laid out at a tempo. Only the starts matter, not pitches. */
export function patternTimeline(meter: string, pattern: string, bpm: number): Timeline {
  const key = `${meter}|${pattern}`;
  let score = patternScores.get(key);
  if (!score) {
    score = parseScore(rhythmAbc(meter, pattern));
    patternScores.set(key, score);
  }
  const bars = score.bars.map((b) => b.number);
  return passageTimeline(score, Math.min(...bars), Math.max(...bars), bpm, { pitched: false });
}

/** The shortest gap between two neighbouring note starts, in milliseconds. Infinity for fewer than two notes. */
export function shortestGap(onsets: readonly Pick<Onset, 'ms'>[]): number {
  let gap = Infinity;
  for (let i = 1; i < onsets.length; i += 1) {
    const d = onsets[i]!.ms - onsets[i - 1]!.ms;
    if (d > 0 && d < gap) gap = d;
  }
  return gap;
}
