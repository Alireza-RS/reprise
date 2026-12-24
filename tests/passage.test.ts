// A part of a song as it is sung: the notes asked for, the words about the key,
// what a try comes to, what is said of it, and what is kept. The passages are
// written down as they were judged; judging itself is tested in sung.test.ts.

import { describe, expect, it } from 'vitest';
import { builtInSongs } from '../src/engine/songs/library';
import { passageTimeline } from '../src/engine/time/timeline';
import type { SungFinding } from '../src/engine/voice/findings';
import { fitTune, movedBy } from '../src/engine/voice/fit';
import type { Sung, SungNote } from '../src/engine/voice/sung';
import { Finding, OtherFindings } from '../src/features/voice/findingWords';
import type { Bar } from '../src/features/voice/Graph';
import { askedIn, noteWords, resultOf, whereWords } from '../src/features/voice/passage';
import {
  isWorthKeeping,
  lineOfTake,
  noteDown,
  pairsOf,
  thinned,
  type Take,
} from '../src/features/voice/takes';
import { awayWords, jumpWords, offWords } from '../src/features/voice/words';
import { wordsOf } from './helpers/words';

const songs = builtInSongs();
const { score } = songs.find((s) => s.id === 'morning-round')!;
const whole = score.melody.map((n) => ({ midi: Math.round(n.midi), length: n.durTicks }));

const BARS: Bar[] = [50, 52, 59, 57].map((midi, i) => ({ ms: i * 600, lengthMs: 600, midi }));

/** Four notes as they were judged: how far off each was in cents, or null for one that was not heard. */
function judged(offs: readonly (number | null)[], more: Partial<Sung> = {}): Sung {
  const notes = offs.map((off, i): SungNote => {
    const bar = BARS[i]!;
    return {
      outcome: off === null ? 'missing' : Math.abs(off) <= 50 ? 'right' : off < 0 ? 'low' : 'high',
      midi: off === null ? null : bar.midi + off / 100,
      off,
      from: bar.ms,
      to: bar.ms + bar.lengthMs,
      heard: off === null ? 0 : 1,
      start: null,
      sag: null,
      wobble: null,
      late: null,
    } as SungNote;
  });
  return {
    notes,
    right: notes.filter((n) => n.outcome === 'right').length,
    total: notes.length,
    moved: 0,
    overall: 0,
    ...more,
  } as Sung;
}

describe('the notes of a part', () => {
  it('stand at their moments, moved as a whole, with the words cut as they are sung', () => {
    const timeline = passageTimeline(score, 1, 2, 60);
    const [asked, lower] = [askedIn(score, timeline, 0), askedIn(score, timeline, -14)];
    expect(asked.map((b) => b.midi)).toEqual(whole.slice(0, asked.length).map((n) => n.midi));
    expect(lower.map((b, i) => b.midi - asked[i]!.midi)).toEqual(asked.map(() => -14));
    expect(asked[0]!.ms).toBe(0);
    for (const [i, bar] of asked.slice(1).entries())
      expect(bar.ms).toBeCloseTo(asked[i]!.ms + asked[i]!.lengthMs, 6);
    const words = ['Morn-', 'ing', 'comes', 'and', 'light', 're-', 'turns,'];
    expect(asked.map((b) => b.word)).toEqual(words);
  });
});

describe('the words about the key', () => {
  const range = { low: 43, high: 62 };
  const at = (shift: number, within = range) => whereWords(score, movedBy(whole, within, shift));

  it('name the key, how far that is from the page, and where the voice will be', () => {
    expect(at(0, { low: 55, high: 76 })).toBe(
      'In C major, where it is written: C4 to G4. All of it lies in your easy range.',
    );
    expect(at(-12)).toBe(
      'In C major, its own key, an octave lower: C3 to G3. All of it lies in your easy range.',
    );
    expect(at(24, { low: 60, high: 96 })).toContain('its own key, 2 octaves higher: C6 to G6.');
    expect(at(-15)).toContain('In A major, 15 semitones lower than written: A2 to E3.');
    expect(at(1, { low: 55, high: 76 })).toContain('1 semitone higher than written');
    expect(at(fitTune(whole, score.signature, range).shift)).toContain(
      'All of it lies in your easy range.',
    );
  });

  it('say on which side it reaches beyond the voice', () => {
    expect(at(-3)).toContain('Its top note is 2 semitones above your easy range.');
    expect(at(-18)).toContain('Its lowest note is 1 semitone below your easy range.');
    expect(at(-12, { low: 49, high: 54 })).toContain(
      'Its top note is 1 semitone above your easy range, and its lowest note is 1 semitone below it.',
    );
  });
});

describe('what a try comes to', () => {
  const FULL = { bpm: 100, target: 100 };
  const tried = (sung: Sung, more: Partial<Parameters<typeof resultOf>[0]> = {}) =>
    resultOf({ sung, findings: [], bars: BARS, ...FULL, isMet: () => false, ...more });

  it('is finished only at the marked speed and in the key that was given', () => {
    const right = judged([0, 10, -10, 0]);
    expect(tried(right)).toEqual({
      correct: true,
      grade: 3,
      source: 'mic',
      wrong: 0,
      total: 4,
      level: 100,
      cents: 0,
      seen: [],
    });
    expect(tried(right, { bpm: 80 })).toMatchObject({ correct: true, grade: 2, level: 80 });
    expect(tried({ ...right, moved: -3 })).toMatchObject({ correct: true, grade: 2 });
    expect(tried(judged([0, 0, 90, 0]))).toMatchObject({ correct: false, grade: 1, wrong: 1 });
  });

  it('holds the first note that was wrong, and what was sung instead', () => {
    const { expected, got } = tried(judged([0, null, -140, 80]));
    expect([expected, got]).toEqual(['B3', 'A♯3']);
    expect(tried(judged([null, null, 0, 0]))).not.toHaveProperty('expected');
    expect(tried(judged([20, 30, 40, 26], { overall: 28.6 })).cents).toBe(29);
    expect(tried(judged([null, null, null, null], { overall: null }))).not.toHaveProperty('cents');
  });

  it('marks what lies beneath the slips as well, once each, and only where it has been met', () => {
    const findings: SungFinding[] = [
      { kind: 'jumps', count: 1, of: 2, cents: 120, note: 2 },
      { kind: 'sags', count: 2, of: 2, cents: -60 },
      { kind: 'unsteady', cents: 40 },
      { kind: 'faint', heard: 1, of: 4 },
    ];
    const sung = judged([0, 0, -120, 0]);
    expect(tried(sung, { findings })).not.toHaveProperty('also');
    expect(tried(sung, { findings, isMet: () => true }).also).toEqual([
      { skill: 'voice.interval', correct: false },
      { skill: 'voice.steady', correct: false },
    ]);
    expect(tried(sung, { findings, isMet: (id) => id === 'voice.steady' }).also).toEqual([
      { skill: 'voice.steady', correct: false },
    ]);
  });
});

describe('what is said', () => {
  it('of a distance, without a number where there is nothing to do about it', () => {
    expect([-9, 9, -30, 1.2 * 100].map((c) => offWords(c))).toEqual([
      'right on it',
      'right on it',
      '30 cents low',
      '120 cents high',
    ]);
    expect(offWords(-30, 'short of', 'beyond')).toBe('30 cents short of');
    expect([-3, 1, 12, -12, 0.3, -0.3, 15].map(awayWords)).toEqual([
      '3 semitones lower',
      '1 semitone higher',
      'an octave higher',
      'an octave lower',
      '30 cents higher',
      '30 cents lower',
      '15 semitones higher',
    ]);
    expect([7, -3, 12, -1, 11].map(jumpWords)).toEqual([
      'a perfect fifth up',
      'a minor third down',
      'an octave up',
      'a minor second down',
      'a major seventh up',
    ]);
  });

  it('of a note that is pointed at', () => {
    const [low, none, fine, sinking] = judged([-70, null, 4, 20]).notes;
    expect(noteWords(BARS[0]!, low!)).toBe('D3: 70 cents low');
    expect(noteWords(BARS[1]!, none!)).toBe('E3: not heard');
    expect(noteWords(BARS[2]!, fine!)).toBe('B3: right on it');
    expect(noteWords(BARS[3]!, { ...sinking!, sag: -45 })).toBe(
      'A3: 20 cents high, sinking towards its end',
    );
    expect(noteWords(BARS[3]!, { ...sinking!, sag: 45 })).toContain(', rising towards its end');
    expect(noteWords(BARS[3]!, { ...sinking!, sag: -20 })).toBe('A3: 20 cents high');
  });

  const says = (finding: SungFinding) => wordsOf(Finding({ findings: [finding], targets: BARS }));

  it.each<[SungFinding, string]>([
    [{ kind: 'faint', heard: 0, of: 4 }, 'The microphone heard no voice.'],
    [{ kind: 'faint', heard: 1, of: 4 }, 'Only 1 of 4 notes reached the microphone.'],
    [
      { kind: 'other-key', semitones: -3 },
      'You had the tune, 3 semitones lower than it was asked for.',
    ],
    [{ kind: 'other-key', semitones: 12 }, 'You had the tune, an octave higher than'],
    [
      { kind: 'level', sung: 0.4, asked: 9 },
      'The tune covers 9 semitones, and your voice stayed within 1 semitone.',
    ],
    [{ kind: 'all-off', cents: -62 }, 'All of it lay about 60 cents low, evenly.'],
    [{ kind: 'all-off', cents: -62 }, 'let it rise until it melts'],
    [{ kind: 'all-off', cents: 58 }, 'All of it lay about 60 cents high, evenly.'],
    [{ kind: 'all-off', cents: 58 }, 'let it sink until it melts'],
    [
      { kind: 'drift', cents: -80 },
      'Your key sank by about 80 cents from the beginning to the end.',
    ],
    [{ kind: 'drift', cents: -80 }, 'down is a little too wide or each step up too small'],
    [{ kind: 'drift', cents: 80 }, 'Your key rose by about 80 cents'],
    [
      { kind: 'jumps', count: 1, of: 3, cents: 110, note: 2 },
      'One jump came out too short, by about 110 cents, most of all E3 to B3.',
    ],
    [
      { kind: 'jumps', count: 2, of: 3, cents: -70, note: 2 },
      '2 of 3 jumps came out too wide, by about 70 cents',
    ],
    [
      { kind: 'top-low', cents: -65, midi: 59 },
      'The highest notes, around B3, stayed about 65 cents low',
    ],
    [
      { kind: 'slides', count: 3, of: 4, cents: -148 },
      'You slid into 3 of 4 notes from about 150 cents below.',
    ],
    [{ kind: 'slides', count: 3, of: 4, cents: 148 }, 'from about 150 cents above.'],
    [
      { kind: 'sags', count: 1, of: 2, cents: -50 },
      'A long note sank by about 50 cents towards the end. The air was running out.',
    ],
    [
      { kind: 'sags', count: 2, of: 2, cents: 50 },
      '2 long notes rose by about 50 cents towards the end. You pressed',
    ],
    [{ kind: 'unsteady', cents: 42 }, 'Held notes swayed by about 40 cents.'],
    [{ kind: 'late', ms: 163 }, 'You came in about 160 ms after the beat. A voice needs a moment'],
    [
      { kind: 'late', ms: -118 },
      'You came in about 120 ms before the beat. Let the click come first.',
    ],
    [
      { kind: 'gaps', count: 3, of: 6 },
      'The voice stopped between notes 3 times where the tune goes on.',
    ],
  ])('of %o: %s', (finding, words) => {
    expect(says(finding)).toContain(words);
  });

  it('first of what explains the most, and of the rest beneath it', () => {
    const findings: SungFinding[] = [
      { kind: 'late', ms: 160 },
      { kind: 'unsteady', cents: 40 },
      { kind: 'gaps', count: 3, of: 6 },
    ];
    expect(wordsOf(Finding({ findings, targets: BARS }))).toContain('You came in');
    expect(wordsOf(Finding({ findings, targets: BARS }))).not.toContain('swayed');
    const rest = wordsOf(OtherFindings({ findings, targets: BARS }));
    expect(rest).toContain('swayed');
    expect(rest).toContain('The voice stopped');
    expect(rest).not.toContain('You came in');
    expect(Finding({ findings: [], targets: BARS })).toBeNull();
    expect(OtherFindings({ findings: findings.slice(0, 1), targets: BARS })).toBeNull();
  });
});

describe('what is kept of a recording', () => {
  const take = (id: string, at: number, song: string, part = '1-2'): Take => ({
    id,
    at,
    notes: { song, part } as Take['notes'],
  });

  it('is the first of every part and the latest, those sung last standing first', () => {
    const takes = [
      take('a', 1, 'one'),
      take('b', 2, 'two'),
      take('c', 3, 'one', '3-4'),
      take('d', 4, 'one'),
      take('e', 5, 'two'),
      take('f', 6, 'one'),
    ];
    const pairs = pairsOf(takes).map(({ first, latest }) => [first.id, latest?.id ?? null]);
    expect(pairs).toEqual([
      ['a', 'f'],
      ['b', 'e'],
      ['c', null],
    ]);
    expect(pairsOf([])).toEqual([]);
  });

  it('needs at least half of the notes to have been heard', () => {
    expect(isWorthKeeping(judged([0, -90, null, null]))).toBe(true);
    expect(isWorthKeeping(judged([0, null, null, null]))).toBe(false);
    expect(isWorthKeeping({ ...judged([]), total: 0 })).toBe(false);
  });

  it('is written small, and reads as it was drawn', () => {
    const line = Array.from({ length: 300 }, (_, i) => ({
      ms: i * 10.67,
      midi: 57 + Math.sin(i / 30) / 3,
      level: 0.1,
    }));
    const small = thinned(line);
    expect(small.length).toBeGreaterThan(55);
    expect(small.length).toBeLessThan(75);
    const again = lineOfTake({ line: small } as Take['notes']);
    for (const p of again) {
      const was = line.reduce((a, b) => (Math.abs(b.ms - p.ms) < Math.abs(a.ms - p.ms) ? b : a));
      expect(Math.abs(was.midi - p.midi)).toBeLessThan(0.006);
    }
    expect(noteDown(BARS, judged([0, -90, null, 90]))).toEqual([
      [0, 600, 50, 'right'],
      [600, 600, 52, 'low'],
      [1200, 600, 59, 'missing'],
      [1800, 600, 57, 'high'],
    ]);
  });
});
