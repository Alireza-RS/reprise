// The small singing exercises: which notes they choose, what they say while
// somebody sings, and how they judge a try. The voices are made up, and no
// microphone or page is needed: what the page does with this is tested in
// e2e/voice.spec.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { setRules } from '../src/engine/rules';
import { figureFor, slideFor } from '../src/engine/voice/exercise';
import type { VoicePoint } from '../src/engine/voice/line';
import type { VoiceRange } from '../src/engine/voice/range';
import {
  breathPlan,
  joinPlan,
  jumpPlan,
  matchPlan,
  slidePlan,
  type ExercisePlan,
} from '../src/features/voice/plans';
import { lineOf, type SungTone } from './helpers/voice';
import { wordsOf } from './helpers/words';

afterEach(() => setRules());

/** A voice that goes from height to height in straight lines: moments in seconds and keys, null for silence. */
function drawn(...way: readonly (readonly [seconds: number, midi: number | null])[]): VoicePoint[] {
  const out: VoicePoint[] = [];
  way.slice(1).forEach(([to, end], i) => {
    const [from, begin] = way[i]!;
    if (begin === null || end === null) return;
    for (let ms = from * 1000; ms < to * 1000; ms += 10)
      out.push({
        ms,
        midi: begin + ((end - begin) * (ms - from * 1000)) / (to * 1000 - from * 1000),
        level: 0.1,
      });
  });
  return out;
}

/** Goes through an exercise as the page does: looks at the line every 80 ms until there is nothing more to wait for. */
function go(plan: ExercisePlan, line: readonly VoicePoint[], patience = 12_000) {
  const said: string[] = [];
  const shares: number[] = [];
  const until = (line.at(-1)?.ms ?? 0) + patience;
  let over: number | null = null;
  let heard: readonly VoicePoint[] = [];
  for (let t = 0; t <= until && over === null; t += 80) {
    heard = line.filter((p) => p.ms <= t);
    const { say, detail, share, isOver } = plan.watch(heard, t);
    if (isOver) over = t;
    else {
      const words = detail ? `${say} (${detail})` : say;
      if (words !== said.at(-1)) said.push(words);
      if (share !== undefined) shares.push(share);
    }
  }
  const { result, says } = plan.judge(heard);
  return { said, shares, over, result, says: wordsOf(says) };
}

const sung = (tones: readonly SungTone[], seconds: number) => lineOf(tones, seconds, { stray: 3 });

describe('matching a note', () => {
  it('says at every moment which way to go, and is over once the note has been held', () => {
    const { said, shares, over, result, says } = go(
      matchPlan(60, 2),
      drawn(
        [0.5, 56],
        [1.2, 56],
        [2, 58.4],
        [2.6, 58.4],
        [3.2, 59.3],
        [3.8, 61.8],
        [4.2, 60.15],
        [8, 60.15],
      ),
    );
    expect(said).toEqual([
      'Hum it back.',
      '▲ Higher (a good way)',
      '▲ Higher (a bit more)',
      '▲ Higher (just a touch)',
      'On it. Stay there.',
      '▼ Lower (just a touch)',
      '▼ Lower (a bit more)',
      '▼ Lower (just a touch)',
      'On it. Stay there.',
    ]);
    // On the note from 4.1 s on, for two seconds.
    expect(over!).toBeGreaterThan(5900);
    expect(over!).toBeLessThan(6300);
    expect(shares.at(-1)).toBeGreaterThanOrEqual(0.9);
    expect(result).toEqual({ correct: true, grade: 2, cents: 15, expected: 'C4' });
    expect(says).toMatch(
      /^You held C4, 15 cents high on average\. It took you 3\.\d seconds to get there\.$/,
    );
  });

  it('gives the best mark for a note found at once and held right on it', () => {
    const tried = (off: number, wait = 0) =>
      go(
        matchPlan(57, 2),
        drawn([0.5, 55], [0.5 + wait, 55], [0.7 + wait, 57 + off], [9 + wait, 57 + off]),
      );
    expect(tried(0)).toMatchObject({ result: { grade: 3 }, says: 'You held A3, right on it.' });
    expect(tried(0.2).result.grade).toBe(3);
    expect(tried(-0.4)).toMatchObject({ result: { correct: true, grade: 2, cents: -40 } });
    expect(tried(-0.4).says).toBe('You held A3, 40 cents low on average.');
    expect(tried(0, 3).result.grade).toBe(2);
    // The learner decides how near is near enough, and how long is long enough.
    setRules({ onNoteWithin: 25 });
    expect(tried(-0.4).result.correct).toBe(false);
    expect(go(matchPlan(57, 4), drawn([0, 57], [3, 57])).over).toBeNull();
    expect(go(matchPlan(57, 4), drawn([0, 57], [5, 57])).over).not.toBeNull();
  });
});

describe('one note on one breath', () => {
  const held = (seconds: number, more: Partial<SungTone> = {}, goal = 6) =>
    go(breathPlan(52, goal), sung([{ at: 0.4, dur: seconds, midi: 52, ...more }], seconds + 1));

  it('counts the seconds, and is over when the voice has stopped', () => {
    const { said, shares, over, result, says } = held(6.5);
    expect(said).toEqual(['Breathe in, and begin.', 'Evenly…', 'There. Let go when you like.']);
    expect(shares[0]).toBe(0);
    expect(shares.at(-1)).toBeGreaterThan(1);
    expect(over!).toBeGreaterThan(7400);
    expect(over!).toBeLessThan(7900);
    expect(result).toMatchObject({ correct: true, grade: 3, level: 6 });
    expect(says).toMatch(
      /^6\.\d seconds on one breath, straying about \d cents from the middle\. Steady from beginning to end\.$/,
    );
  });

  it('takes vibrato for what it is', () => {
    const { result, says } = held(6.5, { vibrato: 45 });
    expect(result.correct).toBe(true);
    expect(says).toMatch(/with an even waver 5\.\d times a second\. That is vibrato/);
  });

  it('has a word for next to nothing', () => {
    const { over, result, says } = go(breathPlan(52, 4), drawn([0, 52], [0.2, 52]));
    expect(over).toBeNull();
    expect(result).toEqual({ correct: false, grade: 1 });
    expect(says).toContain('too short to say anything about');
  });
});

describe('sliding up to a note', () => {
  const plan = () => slidePlan(55, 59);

  it('leads from the first note to the second, and is over once that has been held', () => {
    const { said, over, result, says } = go(
      plan(),
      drawn([0.4, 55], [1.2, 55], [2.4, 59], [2.6, 59.8], [2.9, 59.15], [6, 59.15]),
    );
    expect(said).toEqual([
      'Begin on G3.',
      'Now up, in one slide.',
      '▲ Further up',
      'There. Stay.',
      '▼ Too far',
      'There. Stay.',
    ]);
    expect(over!).toBeLessThan(4300);
    expect(result).toMatchObject({ correct: true, grade: 2, expected: 'B3', cents: 15 });
    expect(says).toMatch(
      /^Landed 15 cents high, after going 7\d cents beyond it and coming back\.$/,
    );
  });
});

describe('joining three notes', () => {
  const plan = () => joinPlan([52, 56, 59]);

  it('waits for all three, also when there is silence between them', () => {
    const joined = go(
      plan(),
      drawn([0.4, 52], [1.2, 52], [1.3, 56], [2.1, 56], [2.2, 59], [3, 59]),
    );
    expect(joined.said).toEqual(['All three on one “ah”.', 'Keep the air moving…']);
    expect(joined.over!).toBeGreaterThan(3800);
    expect(joined.over!).toBeLessThan(4100);
    expect(joined).toMatchObject({
      result: { correct: true, grade: 3 },
      says: 'One line, without a break, and all three on their notes.',
    });
    // One by one: the pauses do not end the try before the last note.
    const apart = go(
      plan(),
      [drawn([0.4, 52], [1, 52]), drawn([1.3, 56], [1.9, 56]), drawn([2.2, 59], [2.8, 59])].flat(),
    );
    expect(apart.over!).toBeGreaterThan(3600);
    expect(apart.result).toMatchObject({ correct: false, grade: 1 });
    expect(apart.says).toContain('The voice stopped twice or more on the way, for 3');
    const once = go(
      plan(),
      [drawn([0.4, 52], [1.2, 52], [1.3, 56], [2, 56]), drawn([2.25, 59], [3, 59])].flat(),
    );
    expect(once.says).toContain('The voice stopped once on the way, for 26');
  });
});

describe('jumping to a note', () => {
  const two = (from: number, to: number) =>
    [drawn([0.4, from], [1.2, from]), drawn([1.8, to], [4, to])].flat();

  it('asks for one note, then for the jump, and is over once the second has been held', () => {
    const { said, over, result, says } = go(jumpPlan(50, 7, true), two(50, 57));
    expect(said).toEqual([
      'Sing D3.',
      'Now a perfect fifth up. (Hear it first, then sing it.)',
      'Hold it…',
    ]);
    expect(over!).toBeLessThan(3500);
    expect(result).toEqual({
      correct: true,
      grade: 3,
      cents: 0,
      expected: 'a perfect fifth up',
      got: 'a perfect fifth up',
    });
    expect(says).toBe('A perfect fifth up, D3 to A3: right on it.');
    // There is time to imagine the second note, but not for ever.
    expect(go(jumpPlan(50, 7, true), drawn([0.4, 50], [1.2, 50])).over!).toBeGreaterThan(3600);
  });

  it('measures the jump, not the notes: from where the first one was sung', () => {
    expect(go(jumpPlan(50, 7, true), two(50.6, 57.6)).result).toMatchObject({
      correct: true,
      grade: 3,
    });
    expect(go(jumpPlan(50, 7, true), two(50.6, 57)).says).toContain('60 cents too short');
  });

  it('shows the second note only the first time, and always afterwards', () => {
    const [shown, hidden] = [jumpPlan(50, 7, true), jumpPlan(50, 7, false)];
    expect(shown.bands.map((b) => b.midi)).toEqual([50, 57]);
    expect(hidden.bands.map((b) => b.midi)).toEqual([50]);
    expect(hidden.bandsAfter!.map((b) => b.midi)).toEqual([50, 57]);
    expect([!!shown.isBlind, !!hidden.isBlind]).toEqual([false, true]);
    // Only the first note is given before. How the jump goes is there to be heard afterwards.
    expect([hidden.asks.midis, hidden.answer!.midis]).toEqual([[50], [50, 57]]);
  });
});

describe('the notes of an exercise', () => {
  const VOICES: VoiceRange[] = [
    { low: 41, high: 58 },
    { low: 45, high: 69 },
    { low: 57, high: 72 },
    { low: 50, high: 57 },
  ];
  const roll = dice(11);

  it('lie in the voice for a slide, four or five semitones apart', () => {
    for (const range of VOICES) {
      const heights = new Set<number>();
      for (let i = 0; i < 40; i += 1) {
        const [low, high] = slideFor(range, roll);
        expect(low).toBeGreaterThanOrEqual(range.low);
        expect(high).toBeLessThanOrEqual(range.high);
        heights.add(high - low);
      }
      expect([...heights].sort()).toEqual([4, 5]);
    }
  });

  it('are another figure every time, all of it in the voice', () => {
    for (const range of VOICES) {
      const figures = [0, 1, 2, 3, 4].map((tries) => figureFor(range, tries, roll()));
      for (const figure of figures) {
        expect(Math.min(...figure)).toBeGreaterThanOrEqual(range.low);
        expect(Math.max(...figure)).toBeLessThanOrEqual(range.high);
      }
      const shapes = figures.map((f) => f.map((m) => m - Math.min(...f)).join(' '));
      expect(new Set(shapes).size).toBe(5);
      expect(shapes[0]).toBe('0 2 4');
    }
  });
});
