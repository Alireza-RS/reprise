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
import { asPlayed, secondsPerQuarter, songAsPlayed } from '../src/features/songs/player';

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

  it('begins at once, from whatever bar', () => {
    for (const fromBar of [0, 1, 2, 4]) {
      const { events, marks } = asPlayed(TWO_HANDS, fromBar);
      expect(Math.min(...events.map(({ at }) => at))).toBeLessThan(2 * HAND);
      expect(Math.min(...marks.map(({ bar }) => bar))).toBe(fromBar);
    }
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
    const third = asPlayed(WITH_LETTERS, 2);
    const first = third.events.slice(third.marks.length).filter(({ at }) => at < 1.9);
    expect(new Set(first.map(({ midi }) => Number(midi) % 12))).toEqual(new Set([9, 0, 4]));
  });

  it('is played as it stands while it is written: no pedal, no slowing down, the chords all the same', () => {
    const whole = asPlayed(TWO_HANDS).events;
    const plain = asPlayed(TWO_HANDS, 0, false).events;
    const pace = secondsPerQuarter(TWO_HANDS);
    const ends = (all: typeof plain) => Math.max(...all.map(({ at, dur }) => at + dur));
    expect(ends(plain)).toBeLessThanOrEqual(24 * pace + HAND);
    expect(ends(whole)).toBeGreaterThan(25 * pace);
    // Without the pedal nothing rings into the next note of its own hand.
    const printed = sounding(TWO_HANDS);
    for (const [i, { dur }] of plain.entries()) {
      const place = printed.find(
        ({ midi, start }) =>
          midi === plain[i]!.midi &&
          Math.abs((start / TICKS_PER_QUARTER) * pace - plain[i]!.at) < 0.02,
      );
      expect(dur).toBeLessThanOrEqual((place!.dur / TICKS_PER_QUARTER) * pace + HAND);
    }
    expect(asPlayed(WITH_LETTERS, 0, false).events.length).toBeGreaterThan(
      sounding(WITH_LETTERS).length,
    );
  });

  it('counts the beats that the time signature has', () => {
    const six = abc('M:6/8\nL:1/8\nQ:3/8=90\nK:C', 'c3 d3 | e6 |]');
    expect(secondsPerQuarter(six)).toBeCloseTo(60 / 90 / 1.5, 6);
    // Where nothing says how fast, it goes at an ordinary pace.
    expect(secondsPerQuarter(abc('M:4/4\nL:1/4\nK:C', 'c4 |]'))).toBeCloseTo(60 / 96, 6);
  });

  it('strikes the top of a chord as the tune, and a tune by itself without the pedal', () => {
    const thirds = abc(
      '%%score {1 2}\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\nV:1\nV:2 clef=bass',
      '[V:1] [ce] [df] [eg] [fa] | [gb]4 |]\n[V:2] C,4 | G,,4 |]',
    );
    const { events } = asPlayed(thirds);
    const gainOf = (midi: number) => events.find((one) => one.midi === midi)!.how!.gain!;
    for (const [low, high] of [
      [72, 76],
      [74, 77],
    ] as const)
      expect(gainOf(high)).toBeGreaterThan(1.3 * gainOf(low));
    const alone = asPlayed(
      abc('M:4/4\nL:1/4\nQ:1/4=60\nK:C', "c d e f | g a b c' | c4 | c4 | c4 |]"),
    );
    for (const { dur, how } of alone.events.slice(0, 8)) {
      expect(dur).toBeLessThan(0.94 + 2 * HAND);
      expect(how!.gain!).toBeGreaterThan(0.25);
      expect(how!.gain!).toBeLessThan(0.41);
    }
  });

  it('is nothing where nothing is left to play', () => {
    const page = abc('M:4/4\nL:1/4\nK:C', 'c4 | z4 | z4 |]');
    expect(asPlayed(page, 1)).toEqual({ events: [], marks: [], players: [null], hasDrums: false });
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
    const { events, marks, hasDrums } = songAsPlayed(score, 0, false);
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
    // The same from a page, straight through.
    const page = asPlayed(readAbc(TEXT));
    expect(page.hasDrums).toBe(true);
    expect(beats(page.events.slice(page.marks.length))).toEqual([0, 2, 4, 8]);
  });

  it('lets anybody rest: a voice that rests is not struck and still says where the piece is', () => {
    const all = songAsPlayed(score, 0, false);
    const without = songAsPlayed(score, 0, false, { voices: [0] });
    expect(without.marks).toHaveLength(all.marks.length);
    const tune = without.marks.flatMap(({ voice }, i) => (voice === 0 ? [without.events[i]!] : []));
    expect(tune).toHaveLength(11);
    expect(tune.every(({ midi, play }) => Array.isArray(midi) && midi.length === 0 && !play)).toBe(
      true,
    );
    const low = without.marks.flatMap(({ voice }, i) => (voice === 1 ? [without.events[i]!] : []));
    expect(low.map(({ midi }) => midi)).toEqual([48, 55, 48, 55, 48]);
    // Without the drums nothing of them is left, and the end slows down again.
    const quiet = songAsPlayed(score, 0, false, { drums: true });
    expect(quiet.hasDrums).toBe(false);
    expect(quiet.events).toHaveLength(quiet.marks.length);
    expect(quiet.events[quiet.marks.length - 1]!.at).toBeGreaterThan(16 * 0.5 + 0.2);
    // From the last bar on it begins with that bar's first stroke.
    const end = songAsPlayed(score, 3, false, { voices: [0, 1] });
    expect(beats(end.events.slice(end.marks.length))).toEqual([0]);
  });
});

describe('a song of the library that is played', () => {
  it('has every note of all its voices, repeats and all', () => {
    const songs = builtInSongs();
    expect(songs.length).toBeGreaterThan(5);
    for (const { id, score, instrument } of songs) {
      const { events, marks } = songAsPlayed(score, 0, instrument === 'guitar');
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
    for (const { id, score, instrument } of builtInSongs()) {
      const isGuitar = instrument === 'guitar';
      const { events, marks } = songAsPlayed(score, 0, isGuitar);
      const isAlone = events.length === marks.length && score.voices.length === 1;
      const pace = ticksToSeconds(score, 1);
      let longer = 0;
      const last = Math.max(...marks.map(({ startTick }) => startTick));
      for (const [i, { note, startTick, voice }] of marks.entries()) {
        const { dur, how } = events[i]!;
        const top = marks.filter((one) => one.startTick === startTick && one.voice === voice);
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
      if (isGuitar || isAlone) expect(longer, id).toBe(0);
      else expect(longer, id).toBeGreaterThan(marks.length / 4);
    }
  });

  it('begins with the bar that is asked for', () => {
    const { score } = builtInSongs().find(({ id }) => id === 'small-waltz')!;
    const { events, marks } = songAsPlayed(score, 4, false);
    expect(marks[0]!.note.bar).toBe(4);
    expect(events[0]!.at).toBeLessThan(HAND);
    expect(events.length).toBeLessThan(songAsPlayed(score, 0, false).events.length);
  });
});
