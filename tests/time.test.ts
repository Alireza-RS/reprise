import { STANDARD_RULES } from '../src/engine/rules';
import { describe, expect, it } from 'vitest';
import { RHYTHM_SETS } from '../src/content/rhythms';
import { builtInSongs } from '../src/engine/songs/library';
import { BeatClock } from '../src/engine/time/beatclock';
import {
  CALIBRATION_MIN,
  CALIBRATION_SKIP,
  loopback,
  tapAlong,
} from '../src/engine/time/calibrate';
import {
  MIN_WINDOW_MS,
  chooseOffset,
  estimateShift,
  judgeRun,
  matchPlayed,
  median,
  robustSpread,
  windowFor,
  type PlayedEvent,
} from '../src/engine/time/match';
import {
  TEMPO_MAX,
  TEMPO_MIN,
  atTarget,
  clampTempo,
  nextTempo,
  tempoLadder,
} from '../src/engine/time/tempo';
import { beatMs, passageTimeline, patternTimeline, shortestGap } from '../src/engine/time/timeline';

const songs = builtInSongs();
const song = (id: string) => songs.find((s) => s.id === id)!;

/** A repeatable stand-in for chance: the same "random" numbers on every run. */
function dice(seed = 7) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const beatsOf = (t: { onsets: { beat: number }[] }) => t.onsets.map((o) => o.beat);
const pad = (times: number[], source = 'pad'): PlayedEvent[] => times.map((ms) => ({ ms, source }));

describe('the beat clock', () => {
  it('hands out every beat exactly once, on its exact time, however ragged the timer', () => {
    const clock = new BeatClock(10, 120, 4);
    const roll = dice();
    const got: { index: number; time: number; late: boolean }[] = [];
    let now = 9.95;
    while (now < 20) {
      got.push(...clock.due(now, 0.12));
      now += 0.005 + roll() * 0.085; // the timer wakes 5 to 90 ms later, never evenly
    }
    expect(got.length).toBeGreaterThan(18);
    got.forEach((beat, i) => {
      expect(beat.index).toBe(i);
      expect(beat.time).toBeCloseTo(10 + i * 0.5, 9);
      expect(beat.late).toBe(false);
    });
  });

  it('still hands out beats it was asked for too late, and says so', () => {
    const clock = new BeatClock(0, 120, 4);
    expect(clock.due(0, 0.1).map((b) => b.index)).toEqual([0]);
    // The page froze for 1.3 seconds.
    const after = clock.due(1.3, 0.1);
    expect(after.map((b) => b.index)).toEqual([1, 2]);
    expect(after.map((b) => b.late)).toEqual([true, true]);
    expect(clock.due(1.45, 0.1).map((b) => [b.index, b.late])).toEqual([[3, false]]);
  });

  it('counts bars and the place in the bar', () => {
    const clock = new BeatClock(0, 60, 3);
    const beats = clock.due(0, 7.5);
    expect(beats.map((b) => [b.bar, b.inBar])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 0],
      [2, 1],
    ]);
  });

  it('changes tempo from the next beat on, without moving a beat already promised', () => {
    const clock = new BeatClock(0, 120, 4);
    expect(clock.due(1.6, 0).map((b) => b.time)).toEqual([0, 0.5, 1, 1.5]);
    clock.setTempo(60);
    expect(clock.bpm).toBe(60);
    // Beat 4 stays at 2.0; the gap after it is the first slow one.
    expect(clock.due(4.5, 0).map((b) => b.time)).toEqual([2, 3, 4]);
    clock.setTempo(-5); // nonsense is ignored
    expect(clock.bpm).toBe(60);
  });

  it('stops at its limit', () => {
    const clock = new BeatClock(0, 120, 4, 6);
    expect(clock.done).toBe(false);
    expect(clock.due(100, 0).length).toBe(6);
    expect(clock.done).toBe(true);
    expect(clock.due(200, 0)).toEqual([]);
  });
});

describe('laying a rhythm out in time', () => {
  it('turns beats into milliseconds by the tempo', () => {
    expect(beatMs(60)).toBe(1000);
    expect(beatMs(120)).toBe(500);
    expect(beatMs(80)).toBe(750);
  });

  it('places one-beat and two-beat notes', () => {
    const t = patternTimeline('4/4', 'B B B2 | B2 B B |', 80);
    expect(beatsOf(t)).toEqual([0, 1, 2, 4, 6, 7]);
    expect(t.onsets.map((o) => o.beats)).toEqual([1, 1, 2, 2, 1, 1]);
    expect(t.onsets.map((o) => o.ms)).toEqual([0, 750, 1500, 3000, 4500, 5250]);
    expect(t.onsets.every((o) => o.midi === null)).toBe(true);
    expect(t.beatsPerBar).toBe(4);
    expect(t.countInBeats).toBe(4);
    expect(t.beats).toBe(8);
    expect(t.lengthMs).toBe(6000);
    expect(t.chords).toEqual([]);
  });

  it('places three-beat and four-beat notes', () => {
    const t = patternTimeline('4/4', 'B3 B | B4 |', 60);
    expect(beatsOf(t)).toEqual([0, 3, 4]);
    expect(t.onsets.map((o) => o.beats)).toEqual([3, 1, 4]);
    expect(t.onsets.map((o) => o.previousBeats)).toEqual([0, 3, 1]);
  });

  it('gives a tied note one start, even across a bar line', () => {
    const t = patternTimeline('4/4', 'B B B B- | B2 B2 |', 60);
    expect(beatsOf(t)).toEqual([0, 1, 2, 3, 6]);
    expect(t.onsets[3]!.beats).toBe(3);
    expect(t.onsets[4]!.previousBeats).toBe(3);
  });

  it('leaves rests silent and does not count them as a long note before the next one', () => {
    const t = patternTimeline('4/4', 'B z B z | B B B z |', 60);
    expect(beatsOf(t)).toEqual([0, 2, 4, 5, 6]);
    expect(t.onsets.map((o) => o.previousBeats)).toEqual([0, 0, 0, 1, 1]);
    expect(t.beats).toBe(8);
  });

  it('places eighth and sixteenth notes inside the beat', () => {
    const t = patternTimeline('4/4', 'B/4B/4B/4B/4 B B/2B/2 B | B B B2 |', 60);
    expect(beatsOf(t)).toEqual([0, 0.25, 0.5, 0.75, 1, 2, 2.5, 3, 4, 5, 6]);
    expect(shortestGap(t.onsets)).toBe(250);
  });

  it('places a dotted quarter and the short note after it', () => {
    const t = patternTimeline('4/4', 'B3/2 B/2 B B | B3/2 B/2 B2 |', 60);
    expect(beatsOf(t)).toEqual([0, 1.5, 2, 3, 4, 5.5, 6]);
  });

  it('counts three in a bar for a waltz', () => {
    const t = patternTimeline('3/4', 'B B B | B2 B |', 90);
    expect(t.beatsPerBar).toBe(3);
    expect(t.countInBeats).toBe(3);
    expect(beatsOf(t)).toEqual([0, 1, 2, 3, 5]);
    expect(t.beats).toBe(6);
  });

  it('reads every rhythm pattern in the app as exactly two full bars', () => {
    let patterns = 0;
    for (const set of RHYTHM_SETS) {
      for (const pattern of set.patterns) {
        const t = patternTimeline(set.meter, pattern, 80);
        patterns += 1;
        expect(t.beats, `${set.id}: ${pattern}`).toBe(2 * t.beatsPerBar);
        expect(t.onsets.length, `${set.id}: ${pattern}`).toBeGreaterThanOrEqual(2);
        // Starts are in order and inside the two bars.
        t.onsets.forEach((o, i) => {
          if (i > 0) expect(o.beat).toBeGreaterThan(t.onsets[i - 1]!.beat);
          expect(o.beat).toBeLessThan(t.beats);
        });
      }
    }
    expect(patterns).toBeGreaterThan(30);
    expect(beatsOf(patternTimeline('4/4', RHYTHM_SETS[0]!.patterns[0]!, 80))).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it('lays out bars of a tune with their pitches and the chord carried in', () => {
    const stones = song('stepping-stones').score;
    const first = passageTimeline(stones, 1, 2, 88);
    expect(beatsOf(first)).toEqual([0, 1, 2, 4, 5, 6]);
    expect(first.onsets.map((o) => o.midi)).toEqual([60, 62, 64, 64, 62, 60]);
    expect(first.onsets.map((o) => o.bar)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(first.chords.map((c) => [c.beat, c.symbol])).toEqual([[0, 'C']]);
    expect(first.onsets[1]!.ms).toBeCloseTo(60000 / 88, 9);

    // Bar 2 has no chord printed over it: the C from bar 1 is still sounding.
    const second = passageTimeline(stones, 2, 2, 88);
    expect(second.chords.map((c) => [c.beat, c.symbol])).toEqual([[0, 'C']]);

    const middle = passageTimeline(stones, 3, 4, 88);
    expect(middle.chords.map((c) => [c.beat, c.symbol])).toEqual([
      [0, 'G'],
      [4, 'C'],
    ]);

    // The whole tune: a chord that simply carries on is not listed again.
    const whole = passageTimeline(stones, 1, 8, 88);
    expect(whole.beats).toBe(32);
    expect(whole.chords.map((c) => [c.beat, c.symbol])).toEqual([
      [0, 'C'],
      [8, 'G'],
      [12, 'C'],
      [24, 'G'],
      [28, 'C'],
    ]);
  });

  it('can ask for the rhythm of a tune only', () => {
    const t = passageTimeline(song('stepping-stones').score, 1, 2, 88, { pitched: false });
    expect(t.onsets.every((o) => o.midi === null)).toBe(true);
  });

  it('pads a pickup so that it falls at the end of a full bar', () => {
    const waltz = song('small-waltz').score;
    const t = passageTimeline(waltz, 0, 2, 108);
    // "D | G2 A | B2 G": the D is the third beat of a bar whose first two beats are silent.
    expect(beatsOf(t)).toEqual([2, 3, 5, 6, 8]);
    expect(t.onsets.map((o) => o.midi)).toEqual([62, 67, 69, 71, 67]);
    expect(t.countInBeats).toBe(3);
    expect(t.beats).toBe(9);
    expect(t.chords.map((c) => [c.beat, c.symbol])).toEqual([[3, 'G']]);
  });

  it('holds a note tied across a bar line for its whole length', () => {
    const walk = song('five-finger-walk').score;
    const t = passageTimeline(walk, 11, 12, 96);
    expect(beatsOf(t)).toEqual([0, 1, 2, 3]);
    expect(t.onsets[3]!.beats).toBe(5);
    expect(t.beats).toBe(8);
  });

  it('gives an empty layout for bars that do not exist', () => {
    const t = passageTimeline(song('stepping-stones').score, 40, 41, 88);
    expect(t.onsets).toEqual([]);
    expect(t.lengthMs).toBe(0);
  });
});

describe('the tempo ladder', () => {
  it('climbs in four steps to the marked tempo', () => {
    expect(tempoLadder(116)).toEqual([80, 92, 104, 116]);
    expect(tempoLadder(88)).toEqual([60, 72, 80, 88]);
  });

  it('always rises and always ends on the target', () => {
    for (let target = TEMPO_MIN; target <= TEMPO_MAX; target += 1) {
      const ladder = tempoLadder(target);
      expect(ladder[ladder.length - 1]).toBe(target);
      for (let i = 1; i < ladder.length; i += 1) expect(ladder[i]!).toBeGreaterThan(ladder[i - 1]!);
      expect(ladder[0]!).toBeGreaterThanOrEqual(TEMPO_MIN);
    }
  });

  it('offers the step above the best tempo played so far', () => {
    expect(nextTempo(0, 116)).toBe(80);
    expect(nextTempo(80, 116)).toBe(92);
    expect(nextTempo(92, 116)).toBe(104);
    expect(nextTempo(104, 116)).toBe(116);
    expect(nextTempo(116, 116)).toBe(116);
    expect(nextTempo(132, 116)).toBe(116);
    // A tempo between two steps counts as having passed the lower one.
    expect(nextTempo(85, 116)).toBe(92);
  });

  it('drops a step after two misses in a row, below the ladder if it must', () => {
    expect(nextTempo(80, 116, 1)).toBe(92);
    expect(nextTempo(80, 116, 2)).toBe(80);
    expect(nextTempo(104, 116, 3)).toBe(104);
    expect(nextTempo(0, 116, 2)).toBe(68);
  });

  it('knows when a tempo counts as the marked speed', () => {
    expect(atTarget(116, 116)).toBe(true);
    expect(atTarget(113, 116)).toBe(true);
    expect(atTarget(112, 116)).toBe(false);
    expect(atTarget(140, 116)).toBe(true);
  });

  it('keeps tempos in the range a metronome has', () => {
    expect(clampTempo(10)).toBe(TEMPO_MIN);
    expect(clampTempo(500)).toBe(TEMPO_MAX);
    expect(clampTempo(99.6)).toBe(100);
  });
});

describe('judging taps against the beat', () => {
  const plain = patternTimeline('4/4', 'B B B2 | B2 B B |', 80); // starts at beats 0 1 2 4 6 7
  const at = (beats: number[], shift = 0) => beats.map((b) => b * plain.beatMs + shift);

  it('has a window that narrows for quick notes so a tap belongs to one note only', () => {
    expect(windowFor(plain.onsets)).toBe(STANDARD_RULES.hitWindowMs);
    const eighths = patternTimeline('4/4', 'B/2B/2 B/2B/2 B B | B B B2 |', 120);
    expect(windowFor(eighths.onsets)).toBe(100); // 0.4 of a 250 ms gap
    const sixteenths = patternTimeline('4/4', 'B/4B/4B/4B/4 B B/2B/2 B | B B B2 |', 160);
    expect(windowFor(sixteenths.onsets)).toBe(MIN_WINDOW_MS);
    expect(windowFor([{ ms: 0 }])).toBe(STANDARD_RULES.hitWindowMs);
  });

  it('finds the middle and the scatter of a set of numbers', () => {
    expect(median([5, 1, 9])).toBe(5);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(Number.isNaN(median([]))).toBe(true);
    expect(robustSpread([10, 10, 10, 10])).toBe(0);
    // One wild value barely moves it.
    expect(robustSpread([-10, -5, 0, 5, 10, 400])).toBeLessThan(15);
    expect(robustSpread([7])).toBe(0);
  });

  it('counts taps on the notes as hits and measures how early or late each was', () => {
    const exact = matchPlayed(plain, pad(at([0, 1, 2, 4, 6, 7])));
    expect(exact.hits.length).toBe(6);
    expect(exact.wrong).toBe(0);
    expect(exact.total).toBe(6);
    expect(exact.medianError).toBe(0);

    const late = matchPlayed(plain, pad(at([0, 1, 2, 4, 6, 7], 30)));
    expect(late.hits.map((h) => h.error)).toEqual([30, 30, 30, 30, 30, 30]);
    expect(late.medianError).toBe(30);
    expect(late.spread).toBe(0);

    const early = matchPlayed(plain, pad(at([0, 1, 2, 4, 6, 7], -45)));
    expect(early.medianError).toBe(-45);
    expect(early.wrong).toBe(0);
  });

  it("takes off an input's usual lateness before judging", () => {
    const m = matchPlayed(plain, pad(at([0, 1, 2, 4, 6, 7], 160)), { pad: 160 });
    expect(m.hits.map((h) => h.error)).toEqual([0, 0, 0, 0, 0, 0]);
    // Without the offset the same taps are outside every window.
    const raw = matchPlayed(plain, pad(at([0, 1, 2, 4, 6, 7], 160)));
    expect(raw.hits.length).toBe(0);
    expect(raw.missed.length).toBe(6);
  });

  it('reports a note with no tap as missed', () => {
    const m = matchPlayed(plain, pad(at([0, 1, 2, 6, 7])));
    expect(m.missed).toEqual([3]);
    expect(m.wrong).toBe(1);
  });

  it('tells a tap inside a held note from a tap in a rest and from a double tap', () => {
    // Tapping every beat: beats 3 and 5 fall inside the two-beat notes.
    const held = matchPlayed(plain, pad(at([0, 1, 2, 3, 4, 5, 6, 7])));
    expect(held.hits.length).toBe(6);
    expect(held.extras.map((x) => [x.where, x.onset])).toEqual([
      ['held', 2],
      ['held', 3],
    ]);

    const rests = patternTimeline('4/4', 'B z B z | B B B z |', 80);
    const inRest = matchPlayed(rests, pad([0, 1, 2, 3, 4, 5, 6, 7].map((b) => b * rests.beatMs)));
    expect(inRest.hits.length).toBe(5);
    expect(inRest.extras.map((x) => x.where)).toEqual(['rest', 'rest', 'rest']);

    const double = matchPlayed(plain, pad([...at([0, 1, 2, 4, 6, 7]), 750 + 60]));
    expect(double.extras.map((x) => [x.where, x.onset])).toEqual([['near', 1]]);
    expect(double.wrong).toBe(1);
  });

  it('ignores taps during the count-in and after the last bar', () => {
    const m = matchPlayed(plain, pad([-3000, -2250, -1500, -750, ...at([0, 1, 2, 4, 6, 7]), 6400]));
    expect(m.hits.length).toBe(6);
    expect(m.extras).toEqual([]);
  });

  it('wants the right pitch when the passage has pitches', () => {
    const tune = passageTimeline(song('stepping-stones').score, 1, 2, 60); // C D E2 | E D C2
    const play = (midis: number[], source = 'screen'): PlayedEvent[] =>
      [0, 1, 2, 4, 5, 6].map((beat, i) => ({ ms: beat * 1000, source, midi: midis[i]! }));

    expect(matchPlayed(tune, play([60, 62, 64, 64, 62, 60])).wrong).toBe(0);

    const slip = matchPlayed(tune, play([60, 62, 65, 64, 62, 60]));
    expect(slip.wrongPitch).toEqual([{ onset: 2, got: 65, error: 0, source: 'screen' }]);
    expect(slip.missed).toEqual([]);
    expect(slip.wrong).toBe(1);

    // A wrong pitch the microphone was never sure of is not held against the player.
    const unsure = matchPlayed(tune, [
      ...play([60, 62, 64, 64, 62, 60], 'mic').slice(0, 2),
      { ms: 2000, source: 'mic', midi: 76, sure: false },
      ...play([60, 62, 64, 64, 62, 60], 'mic').slice(3),
    ]);
    expect(unsure.wrongPitch).toEqual([]);
    expect(unsure.missed).toEqual([2]);
    expect(unsure.extras).toEqual([]);
  });

  it('forgives a harmony note that arrives with the right key down the cable', () => {
    const tune = passageTimeline(song('stepping-stones').score, 1, 2, 60);
    const events: PlayedEvent[] = [0, 1, 2, 4, 5, 6].map((beat, i) => ({
      ms: beat * 1000,
      source: 'midi',
      midi: [60, 62, 64, 64, 62, 60][i]!,
    }));
    const withHarmony = matchPlayed(tune, [...events, { ms: 1008, source: 'midi', midi: 65 }]);
    expect(withHarmony.wrong).toBe(0);
    // The same stray note a fifth of a second later is a wrong note.
    const stray = matchPlayed(tune, [...events, { ms: 1200, source: 'midi', midi: 65 }]);
    expect(stray.extras.length).toBe(1);
  });
});

describe('finding how late an input runs from the run itself', () => {
  const onsets = [0, 750, 1500, 3000, 4500, 5250];

  it('finds a steady shift, early or late', () => {
    expect(
      estimateShift(
        onsets,
        onsets.map((t) => t + 85),
        300,
      )!.shift,
    ).toBeCloseTo(85, 6);
    expect(
      estimateShift(
        onsets,
        onsets.map((t) => t - 40),
        300,
      )!.shift,
    ).toBeCloseTo(-40, 6);
  });

  it('is not thrown by one stray tap, and reports the scatter', () => {
    const roll = dice(3);
    const taps = onsets.map((t) => t + 120 + (roll() - 0.5) * 30);
    const found = estimateShift(onsets, [...taps, 2250], 300)!;
    expect(Math.abs(found.shift - 120)).toBeLessThan(15);
    expect(found.spread).toBeLessThan(25);
    expect(found.n).toBe(6);
  });

  it('says nothing when there is too little to go on', () => {
    expect(estimateShift(onsets, [80, 830], 300)).toBeNull();
    expect(estimateShift([], [1, 2, 3], 300)).toBeNull();
    expect(estimateShift(onsets, [], 300)).toBeNull();
  });

  it('uses a stored calibration, the run itself, or nothing, in that order', () => {
    const steady = { shift: 90, spread: 10, n: 8 };
    expect(chooseOffset(70, steady)).toMatchObject({ offset: 70, basis: 'stored', stale: false });
    expect(chooseOffset(undefined, steady)).toMatchObject({
      offset: 90,
      basis: 'run',
      stale: false,
    });
    expect(chooseOffset(undefined, null)).toMatchObject({ offset: 0, basis: 'none', stale: false });
    expect(chooseOffset(undefined, { shift: 90, spread: 10, n: 3 })).toMatchObject({
      basis: 'none',
    });
    expect(chooseOffset(40, null)).toMatchObject({ offset: 40, basis: 'stored' });
  });

  it('doubts a stored calibration when a steady run sits far from it', () => {
    // Stored for a cable; now the sound goes through wireless headphones, 200 ms later.
    expect(chooseOffset(10, { shift: 210, spread: 12, n: 8 })).toMatchObject({
      offset: 210,
      basis: 'run',
      stale: true,
    });
    // A ragged run proves nothing about the device.
    expect(chooseOffset(10, { shift: 210, spread: 70, n: 8 })).toMatchObject({
      offset: 10,
      basis: 'stored',
      stale: false,
    });
    expect(chooseOffset(10, { shift: 210, spread: 12, n: 4 })).toMatchObject({ basis: 'stored' });
  });
});

describe('judging a whole run', () => {
  const plain = patternTimeline('4/4', 'B B B2 | B2 B B |', 80);
  const on = (beats: number[], shift = 0) => pad(beats.map((b) => b * plain.beatMs + shift));

  it('judges an input with no calibration on evenness, whatever its delay', () => {
    const j = judgeRun(plain, on([0, 1, 2, 4, 6, 7], 140));
    expect(j.correct).toBe(true);
    expect(j.grade).toBe(3);
    expect(j.source).toBe('pad');
    expect(j.offsets.pad).toMatchObject({ basis: 'run', stale: false });
    expect(j.offsets.pad!.offset).toBeCloseTo(140, 6);
    expect(j.match.hits.every((h) => Math.abs(h.error) < 1e-6)).toBe(true);
    expect(j.notes).toEqual([]);
  });

  it('judges against a stored calibration and says when the playing sits ahead or behind', () => {
    const fair = judgeRun(plain, on([0, 1, 2, 4, 6, 7], 60), { stored: { pad: 60 } });
    expect(fair.offsets.pad).toMatchObject({ offset: 60, basis: 'stored' });
    expect(fair.notes).toEqual([]);
    expect(fair.grade).toBe(3);

    const rushing = judgeRun(plain, on([0, 1, 2, 4, 6, 7], 0), { stored: { pad: 60 } });
    expect(rushing.correct).toBe(true);
    expect(rushing.notes).toEqual([{ kind: 'ahead', ms: 60 }]);

    const dragging = judgeRun(plain, on([0, 1, 2, 4, 6, 7], 115), { stored: { pad: 60 } });
    expect(dragging.notes).toEqual([{ kind: 'behind', ms: 55 }]);
  });

  it('falls back to evenness and flags the calibration when the delay has clearly changed', () => {
    const j = judgeRun(plain, on([0, 1, 2, 4, 6, 7], 230), { stored: { pad: 20 } });
    expect(j.offsets.pad).toMatchObject({ basis: 'run', stale: true });
    expect(j.correct).toBe(true);
    expect(j.notes).toEqual([]);
  });

  it('passes a run with a slip as hard and fails one with many', () => {
    const oneSlip = judgeRun(
      patternTimeline('4/4', 'B B B B | B B B B |', 80),
      pad([0, 1, 2, 3, 4, 5, 6].map((b) => b * 750)),
    );
    expect(oneSlip.match.missed).toEqual([7]);
    expect(oneSlip.correct).toBe(true); // 1 of 8 is inside the tolerance
    expect(oneSlip.grade).toBe(2);

    const many = judgeRun(plain, on([0, 1, 2]));
    expect(many.correct).toBe(false);
    expect(many.grade).toBe(1);
  });

  it('marks a run that is all there but ragged as hard, and says it was uneven', () => {
    const ragged = judgeRun(
      plain,
      pad([0, 1, 2, 4, 6, 7].map((b, i) => b * 750 + (i % 2 ? 75 : -75))),
    );
    expect(ragged.match.wrong).toBe(0);
    expect(ragged.correct).toBe(true);
    expect(ragged.grade).toBe(2);
    expect(ragged.notes.map((n) => n.kind)).toEqual(['uneven']);
  });

  it('never passes an empty run or an empty passage', () => {
    expect(judgeRun(plain, [])).toMatchObject({ correct: false, grade: 1 });
    const nothing = passageTimeline(song('stepping-stones').score, 40, 41, 88);
    expect(judgeRun(nothing, pad([0, 500]))).toMatchObject({ correct: false, grade: 1 });
  });

  it('notices a long note cut short', () => {
    const long = patternTimeline('4/4', 'B3 B | B4 |', 80); // starts at beats 0, 3 and 4
    // The note after the dotted half comes in a whole beat early.
    const jumped = judgeRun(long, pad([0, 2, 4].map((b) => b * 750)));
    expect(jumped.notes).toContainEqual({ kind: 'long-cut-short', count: 1, of: 1, beats: 3 });
    expect(jumped.notes.some((n) => n.kind === 'tapped-held-note')).toBe(false);
    expect(jumped.correct).toBe(false);

    // Or only a little early, but clearly earlier than the other notes.
    const clipped = judgeRun(long, pad([0, 3 * 750 - 85, 4 * 750]), { stored: { pad: 0 } });
    expect(clipped.notes).toContainEqual({ kind: 'long-cut-short', count: 1, of: 1, beats: 3 });
  });

  it('says when taps fell in rests or inside held notes', () => {
    const rests = patternTimeline('4/4', 'B z B z | B B B z |', 80);
    const everyBeat = pad([0, 1, 2, 3, 4, 5, 6, 7].map((b) => b * 750));
    expect(judgeRun(rests, everyBeat).notes).toContainEqual({ kind: 'tapped-in-rest', count: 3 });
    expect(judgeRun(plain, everyBeat).notes).toContainEqual({ kind: 'tapped-held-note', count: 2 });
  });

  it('leaves the left hand out of the melody when told where the hands divide', () => {
    const tune = passageTimeline(song('stepping-stones').score, 1, 2, 60);
    const melody: PlayedEvent[] = [0, 1, 2, 4, 5, 6].map((beat, i) => ({
      ms: beat * 1000,
      source: 'midi',
      midi: [60, 62, 64, 64, 62, 60][i]!,
    }));
    const chord: PlayedEvent[] = [48, 52, 55].map((midi) => ({ ms: 200, source: 'midi', midi }));
    expect(judgeRun(tune, [...melody, ...chord]).match.extras.length).toBe(3);
    const split = judgeRun(tune, [...melody, ...chord], { ignoreBelow: 60 });
    expect(split.match.wrong).toBe(0);
    expect(split.grade).toBe(3);
  });

  it('keeps a separate offset for each input used in one run', () => {
    const tune = passageTimeline(song('stepping-stones').score, 1, 8, 60);
    const events: PlayedEvent[] = tune.onsets.map((o, i) =>
      i % 2 === 0
        ? { ms: o.ms + 12, source: 'midi', midi: o.midi! }
        : { ms: o.ms + 150, source: 'mic', midi: o.midi!, sure: true },
    );
    const j = judgeRun(tune, events);
    expect(j.offsets.midi!.offset).toBeCloseTo(12, 6);
    expect(j.offsets.mic!.offset).toBeCloseTo(150, 6);
    expect(j.match.wrong).toBe(0);
  });
});

describe('calibration', () => {
  const clicksEvery = (gap: number, n: number) => Array.from({ length: n }, (_, i) => i * gap);

  it('finds the usual gap from click to tap, leaving out the first clicks', () => {
    const roll = dice(11);
    const clicks = clicksEvery(600, 16);
    const taps = clicks.map((c) => c - 25 + (roll() - 0.5) * 24);
    // The first taps are wild while the tapper finds the beat. They must not count.
    taps[0] = clicks[0]! + 190;
    taps[1] = clicks[1]! - 200;
    const result = tapAlong(clicks, taps);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.n).toBe(16 - CALIBRATION_SKIP);
    expect(Math.abs(result.offset + 25)).toBeLessThan(8);
    expect(result.spread).toBeLessThan(15);
  });

  it('copes with a missed click and an extra tap', () => {
    const clicks = clicksEvery(600, 16);
    const taps = clicks.map((c) => c + 40);
    taps.splice(9, 1); // one click not tapped
    taps.push(clicks[12]! + 290); // one stray tap between clicks
    const result = tapAlong(clicks, taps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.offset).toBe(40);
      expect(result.n).toBe(11);
    }
  });

  it('refuses to calibrate from too few taps or from wild ones', () => {
    const clicks = clicksEvery(600, 16);
    const few = tapAlong(
      clicks,
      clicks.slice(0, 9).map((c) => c + 30),
    );
    expect(few).toMatchObject({ ok: false, reason: 'too-few', n: 9 - CALIBRATION_SKIP });
    expect(CALIBRATION_MIN).toBeGreaterThan(9 - CALIBRATION_SKIP);

    const roll = dice(5);
    const wild = tapAlong(
      clicks,
      clicks.map((c) => c + (roll() - 0.5) * 500),
    );
    expect(wild).toMatchObject({ ok: false, reason: 'uneven' });
    expect(tapAlong(clicks, [])).toMatchObject({ ok: false, reason: 'too-few', n: 0 });
  });

  it('measures the round trip of sound from the first arrival of each click', () => {
    const roll = dice(2);
    const clicks = clicksEvery(500, 10);
    const direct = clicks.map((c) => c + 83 + (roll() - 0.5) * 3);
    const echoes = direct.map((t) => t + 37); // the room answers a little later
    const result = loopback(clicks, [...echoes, ...direct]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Math.abs(result.delay - 83)).toBeLessThan(2);
      expect(result.n).toBe(10);
      expect(result.spread).toBeLessThan(3);
    }
  });

  it('says when the clicks were not heard or the delay would not settle', () => {
    const clicks = clicksEvery(500, 10);
    expect(loopback(clicks, [])).toMatchObject({ ok: false, reason: 'not-heard', n: 0 });
    expect(loopback(clicks, [90, 590])).toMatchObject({ ok: false, reason: 'not-heard', n: 2 });
    const roll = dice(9);
    const drifting = clicks.map((c) => c + 40 + roll() * 300);
    expect(loopback(clicks, drifting)).toMatchObject({ ok: false, reason: 'unstable' });
  });
});
