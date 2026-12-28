import { describe, expect, it } from 'vitest';
import { accompanyScore } from '../src/engine/score/accompany';
import { withDrums } from '../src/engine/drums/kit';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import {
  parseScore,
  performAllNotes,
  TICKS_PER_QUARTER,
  ticksToSeconds,
} from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';
import { knownOf, asPlayed, secondsPerQuarter, songAsPlayed } from '../src/features/songs/player';

// What is struck when somebody presses "Hear it": all that is printed, when it
// is due, and nothing that is not there.

const abc = (head: string, body: string) => readAbc(`X:1\nT:Listen\n${head}\n${body}\n`);
/** A hand is up to six thousandths of a second early or late. */
const HAND = 0.0065;
/** Everything that is struck in time, as height and quarter notes, in the order of the keys. */
const list = (all: readonly { midi: number; at: number }[]) =>
  all.map(({ midi, at }) => `${midi}@${at.toFixed(2)}`).sort();

const TWO_HANDS = abc(
  '%%score {1 2}\nM:4/4\nL:1/4\nQ:1/4=80\nK:C\nV:1\nV:2 clef=bass',
  "[V:1] c d e f | g a b c' | [eg]2 [df]2 | c4 | c d e f | g4 |]\n[V:2] C,2 G,2 | E,2 G,2 | C,2 G,,2 | C,4 | C,2 G,2 | [C,E,]4 |]",
);
const WITH_LETTERS = abc(
  'M:4/4\nL:1/4\nQ:1/4=120\nK:C',
  '"C" c d e f | "G" g a b d | "Am" c\' b a g | "F" f2 a2 | "C" c4 | "G" d4 | "C" c4 |]',
);

describe('a page that is played', () => {
  it('has every note of both hands, each when it is due', () => {
    const pace = secondsPerQuarter(TWO_HANDS);
    expect(pace).toBeCloseTo(0.75, 6);
    const { events, marks } = asPlayed(TWO_HANDS);
    const printed = sounding(TWO_HANDS).map(({ midi, start }) => ({
      midi,
      at: start / TICKS_PER_QUARTER,
    }));
    expect(events).toHaveLength(printed.length);
    expect(marks).toHaveLength(printed.length);
    // It slows down over the last five quarter notes before the last stroke, the one at 20.
    const before = (all: typeof printed) => all.filter(({ at }) => at < 14.5);
    const heard = events.map(({ midi, at }) => ({ midi: midi as number, at: at / pace }));
    const near = (all: typeof printed) =>
      list(before(all).map((one) => ({ ...one, at: Math.round(one.at * 4) / 4 })));
    expect(near(heard)).toEqual(near(printed));
    for (const { at } of before(heard))
      expect(Math.abs(at - Math.round(at))).toBeLessThan(HAND / pace);
    // The last note comes late, and not a bar late.
    const last = Math.max(...heard.map(({ at }) => at));
    expect(last).toBeGreaterThan(20.4);
    expect(last).toBeLessThan(24);
  });

  it('rings by the pedal where two hands play', () => {
    const pace = secondsPerQuarter(TWO_HANDS);
    const printed = sounding(TWO_HANDS);
    const { events } = asPlayed(TWO_HANDS);
    const longer = events.filter(({ midi, at, dur }) =>
      printed.some(
        (note) =>
          note.midi === midi &&
          Math.abs((note.start / TICKS_PER_QUARTER) * pace - at) < 0.02 &&
          dur > (note.dur / TICKS_PER_QUARTER) * pace + 0.1,
      ),
    );
    expect(longer.length).toBeGreaterThan(5);
  });

  it('gets its chords under a tune that has only letters for them, and says where the tune is', () => {
    const { events, marks } = asPlayed(WITH_LETTERS);
    const tune = sounding(WITH_LETTERS);
    expect(marks).toHaveLength(tune.length);
    // The first events are the tune, note for note.
    expect(events.slice(0, tune.length).map(({ midi }) => midi)).toEqual(
      tune.map(({ midi }) => midi),
    );
    const under = events.slice(tune.length);
    expect(under.length).toBeGreaterThan(20);
    for (const { midi } of under) expect(midi).toBeLessThan(67);
    // A chord of G in the second bar, which begins after two seconds.
    const second = under
      .filter(({ at }) => at > 1.9 && at < 3.9)
      .map(({ midi }) => Number(midi) % 12);
    expect(new Set(second)).toEqual(new Set([7, 11, 2]));
    // From the third bar on it is A minor that comes first.
    const third = under.filter(({ at }) => at > 3.9 && at < 5.9);
    expect(new Set(third.map(({ midi }) => Number(midi) % 12))).toEqual(new Set([9, 0, 4]));
  });

  it('counts the beats that the time signature has', () => {
    const six = abc('M:6/8\nL:1/8\nQ:3/8=90\nK:C', 'c3 d3 | e6 |]');
    expect(secondsPerQuarter(six)).toBeCloseTo(60 / 90 / 1.5, 6);
    // Where nothing says how fast, it goes at an ordinary pace.
    expect(secondsPerQuarter(abc('M:4/4\nL:1/4\nK:C', 'c4 |]'))).toBeCloseTo(60 / 96, 6);
  });

  it('has its words under the notes, each for as long as it is held', () => {
    const page = abc('M:4/4\nL:1/4\nQ:1/4=60\nK:C', 'c d e2 | f4 |]\nw: la lo-_ ru');
    const { words } = asPlayed(page, false);
    expect(words.map(({ word, joined = false }) => [word, joined])).toEqual([
      ['la', false],
      ['lo', true],
      ['ru', false],
    ]);
    expect(words.map(({ dur }) => Math.round(dur))).toEqual([1, 3, 4]);
  });
});

describe('a song with drums that is played', () => {
  // Two voices and a drummer, at 120 beats a minute: the first two bars are played twice.
  const TEXT = withDrums(
    'X:1\nT:Listen\n%%score 1 2\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1\nV:2 clef=bass\n[V:1] |: c d e f | g4 :| c4 |]\n[V:2] |: C,4 | G,4 :| C,4 |]\n',
    [
      [
        { at: 0, key: 36, loud: 100 },
        { at: 2 * TICKS_PER_QUARTER, key: 38, loud: 110 },
      ],
      [{ at: 0, key: 36, loud: 100 }],
      [{ at: 0, key: 49, loud: 120 }],
    ],
  );
  const score = parseScore(TEXT);
  const beats = (events: readonly { at: number }[]) => events.map(({ at }) => at / 0.5);

  it('has the strokes of its drums after its notes, each on its beat, as often as its bar is played', () => {
    const { events, marks, hasDrums } = songAsPlayed(knownOf({ score }));
    expect(hasDrums).toBe(true);
    expect(marks).toHaveLength(16);
    const strokes = events.slice(marks.length);
    expect(
      strokes.every(({ midi, play }) => Array.isArray(midi) && midi.length === 0 && !!play),
    ).toBe(true);
    expect(beats(strokes)).toEqual([0, 2, 4, 8, 10, 12, 16]);
    // A drummer keeps the time to the end: the last note is where it is written, within what a hand strays.
    const last = events[marks.length - 1]!;
    expect(Math.abs(last.at - 16 * 0.5)).toBeLessThan(HAND);
    // The same from a page. While somebody still writes on it, it goes straight through.
    const page = asPlayed(readAbc(TEXT));
    expect(page.hasDrums).toBe(true);
    expect(beats(page.events.slice(page.marks.length))).toEqual([0, 2, 4, 8, 10, 12, 16]);
    const draft = asPlayed(readAbc(TEXT), false);
    expect(beats(draft.events.slice(draft.marks.length))).toEqual([0, 2, 4, 8]);
  });

  it('says of everything that sounds whose it is, so that anybody can be silent', () => {
    const { events, parts, bars } = songAsPlayed(knownOf({ score }));
    expect(parts.map(({ id }) => id)).toEqual(['0', '1', 'drums']);
    for (const [lane, { spots }] of parts.entries())
      expect(events.filter((one) => one.lane === lane)).toHaveLength(spots.length);
    // The kick is the lowest of its three drums, and lit when it is struck.
    expect(beats(parts[2]!.spots)).toEqual([0, 2, 4, 8, 10, 12, 16]);
    expect(parts[2]!.spots.map(({ high }) => high)).toEqual([0, 1, 0, 0, 1, 0, 2]);
    // What is played twice is there twice, under the same numbers.
    expect(bars.map(({ number }) => number)).toEqual([1, 2, 1, 2, 3]);
    expect(beats(bars)).toEqual([0, 4, 8, 12, 16]);
  });
});

describe('a song of the library that is played', () => {
  /** Those of which all that sounds is on the page. (One is played by a band that is not.) */
  const printedWhole = builtInSongs().filter(({ others }) => !others);

  it('has every note of all its voices, repeats and all', () => {
    expect(printedWhole.length).toBeGreaterThan(5);
    for (const song of printedWhole) {
      const { id, score } = song;
      const { events, marks } = songAsPlayed(knownOf(song));
      const printed = score.voices.flatMap((_, voice) => performAllNotes(score, voice));
      expect(marks, id).toHaveLength(printed.length);
      expect(
        events.slice(0, marks.length).map(({ midi }) => midi),
        id,
      ).toEqual(printed.map(({ note }) => Math.round(note.midi)));
      expect(events.length > marks.length, id).toBe(
        score.voices.length === 1 && score.chordSymbols.length > 0,
      );
      const pace = ticksToSeconds(score, 1);
      const last = Math.max(...printed.map(({ startTick }) => startTick));
      const early = printed.filter(({ startTick }) => startTick < last - 5.5 * TICKS_PER_QUARTER);
      expect(early.length, id).toBeGreaterThan(printed.length / 2);
      // The last stroke comes later than it is due, for the end is slower, but not by much.
      const under = score.voices.length > 1 ? [] : accompanyScore(score);
      const due = Math.max(last, ...under.map(({ at }) => at)) * pace;
      const over = 5 * TICKS_PER_QUARTER * pace;
      const end = Math.max(...events.map(({ at }) => at));
      expect(end - due, id).toBeGreaterThan(0.2 * over);
      expect(end - due, id).toBeLessThan(0.4 * over);
      for (const [i, one] of printed.entries())
        if (early.includes(one))
          expect(Math.abs(events[i]!.at - one.startTick * pace), id).toBeLessThan(HAND);
    }
  });

  it('has its tune in front, and a guitar and a tune by itself ring only as long as they are held', () => {
    for (const song of printedWhole) {
      const { id, score } = song;
      const { events, marks } = songAsPlayed(knownOf(song));
      const isAlone = events.length === marks.length && score.voices.length === 1;
      const pace = ticksToSeconds(score, 1);
      let longer = 0;
      const printed = score.voices.flatMap((_, voice) =>
        performAllNotes(score, voice).map((one) => ({ ...one, voice })),
      );
      const last = Math.max(...printed.map(({ startTick }) => startTick));
      for (const [i, { note, startTick, voice }] of printed.entries()) {
        const { dur, how } = events[i]!;
        const top = printed.filter((one) => one.startTick === startTick && one.voice === voice);
        const isTune = voice === 0 && note.midi === Math.max(...top.map((one) => one.note.midi));
        if (isTune) expect(how!.gain!, id).toBeGreaterThan(0.2);
        else expect(how!.gain!, id).toBeLessThan(0.23);
        if (
          startTick + note.durTicks < last - 5.5 * TICKS_PER_QUARTER &&
          dur > note.durTicks * pace * 0.94 + 2 * HAND
        )
          longer += 1;
      }
      // The foot lets notes ring on where there is one, and there is none on a guitar.
      if (song.instrument === 'guitar' || isAlone) expect(longer, id).toBe(0);
      else expect(longer, id).toBeGreaterThan(marks.length / 4);
    }
  });
});
