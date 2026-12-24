// The small singing exercises: which notes they choose, what they say while
// somebody sings, and how they judge a try. The voices are made up, and no
// microphone or page is needed: what the page does with this is tested in
// e2e/voice.spec.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { setRules } from '../src/engine/rules';
import { figureFor, jumpFor, slideFor } from '../src/engine/voice/exercise';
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

  it('tells a note let go too soon from one that was never found, and from silence', () => {
    const soon = go(matchPlan(60, 3), drawn([0, 60.2], [1.6, 60.2]));
    expect(soon.over).toBeNull();
    expect(soon.result).toEqual({ correct: false, grade: 1, expected: 'C4' });
    expect(soon.says).toContain('You found C4 and let go of it too soon.');
    expect(soon.says).toContain('stayed on it for 3 seconds in one go');
    expect(go(matchPlan(60, 1), drawn([0, 60], [0.6, 60])).says).toContain(
      'for 1 second in one go',
    );

    const low = go(matchPlan(60, 2), drawn([0, 57], [2, 57]));
    expect(low.result).toMatchObject({ correct: false, expected: 'C4', got: 'A3' });
    expect(low.says).toContain('You were near A3, and the note is C4: 3 semitones higher.');
    expect(go(matchPlan(60, 2), drawn([0, 61], [2, 61])).says).toContain(
      'You were near C♯4, and the note is C4: 1 semitone lower.',
    );
    // What was held last counts, not what was passed on the way.
    expect(go(matchPlan(60, 2), drawn([0, 52], [1, 52], [2, 63], [3, 63])).says).toContain(
      'near D♯4',
    );

    const none = go(matchPlan(60, 2), []);
    expect(none.said).toEqual(['Hum it back.']);
    expect(none.says).toContain('The microphone heard no voice.');
    expect(none.result).toEqual({ correct: false, grade: 1, expected: 'C4' });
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

  it('names what was missing: length, evenness, or the end', () => {
    const short = held(3);
    expect(short.result).toMatchObject({ correct: false, grade: 1, level: 6 });
    expect(short.says).toContain('The aim was 6. Sing softer, and the same air lasts longer.');

    const sinking = held(6.5, { sag: -110 });
    expect(sinking.result.correct).toBe(false);
    expect(sinking.says).toMatch(/At the end it sank by \d+ cents: the air was running out\./);
    const rising = held(6.5, { sag: 110 });
    expect(rising.result.correct).toBe(false);
    expect(rising.says).toMatch(/At the end it rose by \d+ cents: you pressed to keep it going\./);

    // Slowly up and down, once in a second and a half: that is no vibrato.
    const swaying = drawn([0.4, 52]).concat(
      Array.from({ length: 650 }, (_, i) => ({
        ms: 400 + i * 10,
        midi: 52 + 0.7 * Math.sin((2 * Math.PI * i) / 150),
        level: 0.1,
      })),
    );
    const shaking = go(breathPlan(52, 6), swaying);
    expect(shaking.result).toMatchObject({ correct: false, grade: 1 });
    expect(shaking.says).toContain('It shook more than half a semitone from side to side.');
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

  it('says what went wrong: the beginning, the end, or no rest at all', () => {
    const clean = go(plan(), drawn([0, 55], [0.8, 55], [1.8, 59], [4, 59]));
    expect(clean).toMatchObject({
      result: { correct: true, grade: 3 },
      says: 'Landed right on it, without going past it.',
    });

    const short = go(plan(), drawn([0, 55], [0.8, 55], [1.8, 58.2], [4, 58.2]));
    expect(short.result).toMatchObject({ correct: false, grade: 1, cents: -80 });
    expect(short.says).toContain('You stopped 80 cents short of B3. Listen for the note');
    const past = go(plan(), drawn([0, 55], [0.8, 55], [1.8, 59.8], [4, 59.8]));
    expect(past.says).toContain('You stopped 80 cents beyond B3. Slow the slide down');

    const below = go(plan(), drawn([0, 53.4], [0.8, 53.4], [1.8, 59], [4, 59]));
    expect(below.result.correct).toBe(false);
    expect(below.says).toContain('You came in 160 cents below G3. Hum the low note first');
    const above = go(plan(), drawn([0, 56.5], [0.8, 56.5], [1.8, 59], [4, 59]));
    expect(above.says).toContain('You came in 150 cents above G3.');

    const restless = go(plan(), drawn([0, 55], [0.5, 55], [1.5, 59], [2.5, 55]));
    expect(restless.result).toEqual({ correct: false, grade: 1, expected: 'B3' });
    expect(restless.says).toContain('You did not come to rest up there.');
    const hardly = go(plan(), drawn([0, 55], [0.3, 55]));
    expect(hardly.over).toBeNull();
    expect(hardly.says).toContain('too short to be a slide');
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

  it('forgives a false start, and a last note that is sung once more', () => {
    // Somebody clears their throat on the first note, waits, and then sings all three.
    const three = (from: number) =>
      drawn(
        [from, 52],
        [from + 0.6, 52],
        [from + 0.7, 56],
        [from + 1.3, 56],
        [from + 1.4, 59],
        [from + 2, 59],
      );
    const second = go(plan(), [...drawn([0.4, 52], [0.8, 52]), ...three(2.2)]);
    expect(second.result).toMatchObject({ correct: true, grade: 3 });
    expect(second.over!).toBeGreaterThan(5000);
    const echo = go(plan(), [...three(0.4), ...drawn([2.9, 59], [3.4, 59])]);
    expect(echo.result.correct).toBe(true);
  });

  it('names the note that was missing or off', () => {
    const off = go(
      plan(),
      drawn([0, 52], [0.8, 52], [0.9, 55.3], [1.7, 55.3], [1.8, 59], [2.6, 59]),
    );
    expect(off.result).toMatchObject({ correct: false, cents: 70 });
    expect(off.says).toBe('Joined well, but G♯3 was 70 cents low.');
    const near = go(
      plan(),
      drawn([0, 52], [0.8, 52], [0.9, 56.4], [1.7, 56.4], [1.8, 59], [2.6, 59]),
    );
    expect(near.result).toMatchObject({ correct: true, grade: 2, cents: 40 });
    const lost = go(plan(), drawn([0, 52], [1.2, 52], [1.6, 59], [2.6, 59]));
    expect(lost.says).toContain('G♯3 was not to be found in it.');
    expect(go(plan(), []).says).toBe('The microphone heard no voice.');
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

  it('says what was sung instead', () => {
    const tried = (width: number, got: number) => go(jumpPlan(55, width, false), two(55, 55 + got));
    expect(tried(7, 5).says).toContain('You sang a perfect fourth up: 200 cents too short.');
    expect(tried(-4, -5).says).toContain('You sang a perfect fourth down: 100 cents too wide.');
    expect(tried(4, 4.6).says).toContain(
      'You sang a perfect fourth up (nearly): 60 cents too wide.',
    );
    expect(tried(4, 0).says).toContain('You sang the same note again');
    expect(tried(7, 7.4).result).toMatchObject({ correct: true, grade: 2, cents: 40 });
    // The other way is neither too short nor too wide.
    expect(tried(7, -5).says).toContain(
      'You went down, and it goes up: a perfect fifth, G3 to D4.',
    );
    expect(tried(-3, 4).says).toContain('You went up, and it goes down: a minor third, G3 to E3.');
    expect(tried(-3, 4).result).toMatchObject({ correct: false, got: 'a major third up' });
    const none = go(jumpPlan(55, 7, false), drawn([0, 55], [0.2, 55]));
    expect(none.result).toEqual({ correct: false, grade: 1, expected: 'a perfect fifth up' });
    expect(none.says).toContain('Nothing was held long enough to read.');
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

  it('are sounded as they are drawn, and are named in the task', () => {
    for (const plan of [
      slidePlan(50, 54),
      joinPlan([52, 54, 52]),
      matchPlan(57, 2),
      breathPlan(50, 6),
    ]) {
      expect(new Set(plan.asks.midis)).toEqual(new Set(plan.bands.map((b) => b.midi)));
      expect(plan.asks.midis.every((m) => m >= plan.low && m <= plan.high)).toBe(true);
      expect(wordsOf(plan.how).length).toBeGreaterThan(150);
    }
    expect(wordsOf(joinPlan([52, 54, 52]).prompt)).toContain('E3, F♯3, E3 on one breath');
    expect(wordsOf(jumpPlan(52, -5, false).prompt)).toBe(
      'Sing the note you hear, then jump a perfect fourth down: 5 semitones.',
    );
  });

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

  it('are the jumps of the song first, and then the commonest ones', () => {
    const wide = { low: 45, high: 69 };
    const widths = (ofSong: number[], range = wide) =>
      [0, 1, 2, 3, 4].map((tries) => jumpFor(range, ofSong, tries, roll()).width);
    expect(widths([])).toEqual([7, 5, 4, 12, 7]);
    expect(widths([-3, 5])).toEqual([-3, 5, 7, 4, -3]);
    expect(widths([3, -3, 4, -4, 9, -9])).toEqual([3, -3, 4, -4, 3]);
    // What is wider than the voice is not asked for.
    expect(widths([9, -4], { low: 50, high: 57 })).toEqual([-4, 7, 5, 4, -4]);
    expect(widths([], { low: 50, high: 53 })).toEqual([4, 4, 4, 4, 4]);
    for (const range of VOICES)
      for (let i = 0; i < 40; i += 1) {
        const { from, width } = jumpFor(range, [-7, 7, -5, 3], i, roll());
        for (const note of [from, from + width]) {
          expect(note).toBeGreaterThanOrEqual(range.low);
          expect(note).toBeLessThanOrEqual(range.high);
        }
      }
  });
});
