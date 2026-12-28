// The lessons as data: that each has the shape the screens rely on, that they
// come in an order in which nothing is used before it is explained, and that
// every number they quote is right. A quoted number is worked out here and
// then looked for in the text, so changing one without the other fails.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isFarsi, type Both } from '../src/app/farsi';
import { DEFAULT_PREFS } from '../src/app/prefs';
import { CHAPTERS, LESSONS, lessonById, type Lesson } from '../src/content/lessons';
import { inNaturalOrder, nextQuestion, optionOrder } from '../src/content/lessons/ask';
import { PART_SECONDS, lessonMinutes, nextPart, pieceSeconds } from '../src/content/lessons/parts';
import { median } from '../src/engine/listen/tempo';
import { parseChord } from '../src/engine/music/chords';
import {
  chordIn,
  degreeOf,
  jobOf,
  numeral,
  ownChords,
  readNumeral,
} from '../src/engine/music/degrees';
import { LETTERS_OF_LOUDNESS } from '../src/engine/score/loudness';
import { SCALE_STEPS, scalePitchClasses, type Key } from '../src/engine/music/scales';
import { noteAtStaffStep, parseNoteName, staffStep } from '../src/engine/music/notes';
import { shuffled } from '../src/engine/random';
import { createScheduler } from '../src/engine/schedule/scheduler';
import { BKT_DEFAULT, bktUpdate, GAP_THRESHOLD } from '../src/engine/skills/bkt';
import { Catalog } from '../src/engine/skills/catalog';
import { GAP_DAYS, type Asked } from '../src/engine/skills/learner';
import { builtInSongs } from '../src/engine/songs/library';
import { readCatalogue } from '../src/engine/songs/pieces';
import { lettersOf } from '../src/engine/songs/walks';
import { chanceOf } from '../src/engine/taste/logistic';
import { wordAt } from '../src/engine/voice/lines';
import { homeOf } from '../src/engine/voice/phrasing';
import { ALL_PLACES } from '../src/screens/Roadmap';
import { DEMO_NAMES } from '../src/ui/demos';
import { beliefsAfter, crowdOf } from '../src/ui/demos/belief';
import { BREATH_MS, breathing, freely, someOf } from '../src/ui/demos/line';
import { coinTossTrial, forecast, makeSound } from '../src/ui/demos/machine';
import {
  BEFORE_VOWEL,
  EAR_DELAY,
  HZ_PER_CM,
  heldByEar,
  syllable,
  underPush,
} from '../src/ui/demos/singing';
import { KARIMI } from '../src/ui/demos/avaz';
import { marginOf } from '../src/engine/solo/answer';
import { besidePiano } from '../src/engine/solo/heights';
import { pickStarts, spectralFlux } from '../src/engine/dsp/flux';
import { SoundMeter } from '../src/engine/listen/sound';
import { DEALS, gapBetween } from '../src/engine/taste/chance';
import { FEET, HALVES } from '../src/features/solo/passages';
import { BETWEEN, keysIn } from '../src/features/solo/words';
import { weightOf } from '../src/features/taste/words';
import { makePiece, PIECE } from '../src/ui/demos/piece';
import { bandOf, dealt, LISTS, lookAtAll, THINGS } from '../src/ui/demos/taste';

const allText = (l: Lesson): string[] => [
  l.title,
  l.gist,
  l.opening,
  ...l.steps.flatMap((s) => [
    s.title,
    ...(s.guess ? [s.guess.prompt, ...s.guess.options] : []),
    ...s.text,
    s.hint ?? '',
    ...(s.after ?? []),
  ]),
  ...l.chain,
  l.say.prompt,
  ...l.say.points,
  ...l.questions.flatMap((q) => [q.prompt, ...q.options, q.explain, ...(q.because ?? [])]),
  l.limits ?? '',
];

/** Checks that a lesson says something, word for word, and says so clearly when it does not. */
function says(id: string, ...phrases: string[]): void {
  const text = allText(lessonById(id)!).join('\n');
  for (const phrase of phrases) expect(text, `“${phrase}” in the lesson “${id}”`).toContain(phrase);
}

/** The text of the right answer to the question that starts like this. */
function answerTo(id: string, start: string): string {
  const q = lessonById(id)!.questions.find((x) => x.prompt.startsWith(start));
  expect(q, `a question of “${id}” that starts “${start}”`).toBeDefined();
  return q!.options[q!.answer]!;
}

describe('the shape of every lesson', () => {
  it('there are fifty-three, each in one chapter, each after the ones it builds on', () => {
    expect(LESSONS).toHaveLength(53);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(53);
    expect(CHAPTERS.flatMap((c) => c.lessons)).toEqual([...LESSONS]);
    const seen = new Set<string>();
    for (const lesson of LESSONS) {
      for (const b of lesson.builds) expect(seen, `${lesson.id} builds on ${b}`).toContain(b);
      seen.add(lesson.id);
    }
  });

  it('each argues in several steps, is said back, and has at least three questions', () => {
    for (const l of LESSONS) {
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(4);
      expect(l.chain.length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.say.points.length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.questions.length, l.id).toBeGreaterThanOrEqual(3);
      expect(
        l.steps.some((s) => s.demo),
        `${l.id} has something to hear or move`,
      ).toBe(true);
      expect(
        l.steps.some((s) => s.guess),
        `${l.id} asks for a guess`,
      ).toBe(true);
      for (const s of l.steps) expect(s.text.length, `${l.id}: ${s.title}`).toBeGreaterThan(0);
      for (const text of allText(l).filter(Boolean)) {
        expect((text.match(/\*/g) ?? []).length % 2, `stars in pairs: ${text}`).toBe(0);
        expect(text, 'no leftover markup or double spaces').not.toMatch(
          / {2}|\bTODO\b|<|undefined/,
        );
      }
    }
  });

  it('every question and guess has one right answer and different options', () => {
    for (const l of LESSONS) {
      for (const q of [...l.questions, ...l.steps.flatMap((s) => (s.guess ? [s.guess] : []))]) {
        expect(q.options[q.answer], q.prompt).toBeTruthy();
        expect(new Set(q.options).size, q.prompt).toBe(q.options.length);
      }
      for (const q of l.questions) {
        expect(q.options.length, q.prompt).toBeGreaterThanOrEqual(3);
        if (!q.because) continue;
        expect(q.because, q.prompt).toHaveLength(q.options.length);
        expect(
          q.because[q.answer],
          `nothing to put right about the right answer: ${q.prompt}`,
        ).toBe('');
      }
    }
  });

  it('every demonstration and every place it names exists, and no demonstration is left over', () => {
    const used = new Set(LESSONS.flatMap((l) => l.steps.flatMap((s) => (s.demo ? [s.demo] : []))));
    for (const name of used) expect(DEMO_NAMES).toContain(name);
    expect([...DEMO_NAMES].filter((name) => !used.has(name))).toEqual([]);
    const places = ALL_PLACES.map((p) => p.path);
    for (const l of LESSONS)
      for (const s of l.steps) if (s.describes) expect(places, l.id).toContain(s.describes);
  });

  it('sources are given in full, and a DOI is only the DOI', () => {
    const sources = LESSONS.flatMap((l) => l.sources ?? []);
    expect(sources.length).toBeGreaterThan(20);
    for (const s of sources) {
      // (An entry of an encyclopaedia has an address and no year.)
      if (!s.url) expect(s.text).toMatch(/\(\d{4}\)/);
      if (s.doi) expect(s.doi).toMatch(/^10\.\d{4,}\/\S+$/);
    }
  });
});

describe('reading a lesson in parts', () => {
  it('no part is longer than a session can carry, and the parts add up to the whole lesson', () => {
    for (const l of LESSONS) {
      let from = 0;
      let seconds = 0;
      let ended = false;
      for (let guard = 0; guard < 20 && !ended; guard += 1) {
        const part = nextPart(l, from);
        expect(part.seconds, `${l.id} from step ${from}`).toBeLessThanOrEqual(PART_SECONDS);
        expect(part.to > from || part.ends, `${l.id} moves on from step ${from}`).toBe(true);
        seconds += part.seconds;
        from = part.to;
        ended = part.ends;
      }
      expect(ended, `${l.id} comes to an end`).toBe(true);
      expect(from).toBe(l.steps.length);
      const all = pieceSeconds(l).reduce((a, b) => a + b, 0);
      expect(Math.abs(seconds - all)).toBeLessThan(5);
      expect(lessonMinutes(l)).toBeGreaterThanOrEqual(3);
      expect(lessonMinutes(l)).toBeLessThanOrEqual(9);
    }
  });

  it('somebody who has read every step still gets the end, with its question', () => {
    const l = LESSONS[0]!;
    expect(nextPart(l, l.steps.length)).toMatchObject({ to: l.steps.length, ends: true });
    expect(nextPart(l, 99)).toMatchObject({ to: l.steps.length, ends: true });
  });

  it('takes at least one step, however little room there is', () => {
    expect(nextPart(LESSONS[0]!, 0, 1)).toMatchObject({ to: 1, ends: false });
  });
});

describe('which question comes next', () => {
  const asked = (entries: [number, Partial<Asked>][]) =>
    new Map(entries.map(([n, a]) => [n, { times: 1, lastAt: 0, lastCorrect: true, ...a }]));

  it('starts with the first and goes round all of them', () => {
    expect(nextQuestion(4)).toBe(0);
    const log = new Map<number, Asked>();
    const order: number[] = [];
    for (let t = 1; t <= 8; t += 1) {
      const n = nextQuestion(4, log);
      order.push(n);
      log.set(n, { times: (log.get(n)?.times ?? 0) + 1, lastAt: t, lastCorrect: true });
    }
    expect(order).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
  });

  it('brings a miss back, but never the question that was on the screen last', () => {
    // Just missed number 0: another one first, and then number 0 again.
    expect(nextQuestion(4, asked([[0, { lastAt: 5, lastCorrect: false }]]))).toBe(1);
    expect(
      nextQuestion(
        4,
        asked([
          [0, { lastAt: 5, lastCorrect: false }],
          [1, { lastAt: 6 }],
        ]),
      ),
    ).toBe(0);
    // Two misses: the one that has waited longest.
    expect(
      nextQuestion(
        4,
        asked([
          [3, { lastAt: 2, lastCorrect: false }],
          [2, { lastAt: 4, lastCorrect: false }],
          [1, { lastAt: 9 }],
        ]),
      ),
    ).toBe(3);
  });

  it('asks the only question there is again', () => {
    expect(nextQuestion(1, asked([[0, { lastAt: 1 }]]))).toBe(0);
  });

  it('ignores a question number that no longer exists', () => {
    expect(nextQuestion(3, asked([[7, { lastAt: 9, lastCorrect: false }]]))).toBe(0);
  });
});

describe('the order of the answers', () => {
  it('is a true shuffle, and the same one for the same seed', () => {
    const q = { options: ['a', 'b', 'c', 'd'] };
    const once = optionOrder(q, 'x:0:0');
    expect(optionOrder(q, 'x:0:0')).toEqual(once);
    expect([...once].sort()).toEqual([0, 1, 2, 3]);
    const seen = new Set(
      Array.from({ length: 200 }, (_, i) => optionOrder(q, `x:0:${i}`).join('')),
    );
    expect(seen.size).toBe(24);
    // Every number lands in every place about equally often.
    const places = Array.from({ length: 4 }, () => 0);
    for (let seed = 0; seed < 4000; seed += 1) places[shuffled(4, seed * 7919).indexOf(0)]! += 1;
    for (const n of places) expect(Math.abs(n - 1000)).toBeLessThan(120);
  });

  it('leaves numbers that go up where they are, and anything marked as in order', () => {
    expect(inNaturalOrder({ options: ['About 13 Hz', 'About 26 Hz', 'About 52 Hz'] })).toBe(true);
    expect(inNaturalOrder({ options: ['30', '20', '10'] })).toBe(false);
    expect(inNaturalOrder({ options: ['The one at 220', 'The one at 440', 'Neither'] })).toBe(
      false,
    );
    expect(inNaturalOrder({ options: ['Once', 'Twice', 'Three times'] })).toBe(false);
    expect(inNaturalOrder({ options: ['Once', 'Twice', 'Three times'], inOrder: true })).toBe(true);
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      expect(optionOrder({ options: ['Once', 'Twice'], inOrder: true }, seed)).toEqual([0, 1]);
      expect(optionOrder({ options: ['12 Hz', '24 Hz', '48 Hz', '96 Hz'] }, seed)).toEqual([
        0, 1, 2, 3,
      ]);
    }
  });

  it('gives no place away: over all lessons the right answer stands everywhere about as often', () => {
    const places = [0, 0, 0, 0];
    let total = 0;
    for (const l of LESSONS)
      l.questions.forEach((q, n) => {
        for (let times = 0; times < 4; times += 1) {
          places[optionOrder(q, `${l.id}:${n}:${times}`).indexOf(q.answer)]! += 1;
          total += 1;
        }
      });
    for (const n of places) expect(n / total).toBeGreaterThan(0.18);
    for (const n of places) expect(n / total).toBeLessThan(0.34);
  });
});

describe('the numbers the lessons quote', () => {
  const keyOf = (letter: 'C' | 'G'): Key => ({ tonic: { letter, alter: 0 }, mode: 'major' });
  const octaves = (ratio: number) => Math.log2(ratio);
  const cents = (ratio: number) => 1200 * octaves(ratio);
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

  it('sound and octaves', () => {
    expect(1000 / 440).toBeCloseTo(2.27, 2);
    says('sound', 'one 440th of a second, a little over 2 thousandths', '343 metres a second');
    expect(hz(57)).toBeCloseTo(220, 6);
    says('sound', '220 Hz is the A below middle C');
    expect(answerTo('sound', 'A record player turns 6 percent')).toContain(
      'every note sounds higher',
    );
    expect(Math.round(hz(60))).toBe(262);
    expect(Math.round(hz(72))).toBe(523);
    expect(answerTo('octave', 'Middle C is about 262 Hz')).toBe('523 Hz');
    const family = (f: number, n: number) => Array.from({ length: n }, (_, i) => f * (i + 1));
    says('octave', `gives out ${family(220, 5).slice(0, 4).join(', ')}, ${220 * 5} Hz`);
    says('octave', `gives out ${family(440, 4).join(', ')}.`);
    for (const f of family(440, 4)) expect(f % 220).toBe(0);
    // Where 130 meets 100: the first number both divide.
    expect(family(130, 20).find((f) => f % 100 === 0)).toBe(1300);
    says('octave', 'They first meet at 1300');
    expect(answerTo('octave', 'Which of these notes has all its harmonics')).toBe('One of 200 Hz');
    expect(answerTo('octave', 'Going up three octaves')).toBe(String(2 ** 3));
  });

  it('twelve semitones', () => {
    const step = 2 ** (1 / 12);
    expect(step.toFixed(4)).toBe('1.0595');
    says('semitone', 'the twelfth root of 2, about 1.0595', 'about 18 Hz a step');
    expect(220 / 12).toBeCloseTo(18.3, 1);
    expect((1.5 ** 12).toFixed(1)).toBe('129.7');
    expect(2 ** 7).toBe(128);
    says('semitone', 'multiply the frequency by 129.7', 'multiply it by 128');
    expect((step ** 7).toFixed(4)).toBe('1.4983');
    says('semitone', 'multiply the frequency by 1.4983', 'one part in nine hundred');
    expect(1.5 / (1.5 - step ** 7)).toBeCloseTo(886, 0);
    /** How far the nearest step of an equal division lies from a true fifth, in cents. */
    const miss = (n: number) =>
      Math.min(...Array.from({ length: n + 1 }, (_, k) => Math.abs((1200 * k) / n - cents(1.5))));
    expect(Math.round(miss(12))).toBe(2);
    expect(Math.round(miss(10))).toBe(18);
    expect(Math.round(miss(11))).toBe(47);
    says(
      'semitone',
      '2 hundredths of a semitone',
      '18 hundredths of a semitone',
      'eleven it is 47',
    );
    const better = Array.from({ length: 40 }, (_, i) => i + 13).find(
      (n) => miss(n) < miss(12) - 1e-6,
    );
    expect(better).toBe(29);
    says('semitone', 'up to 29 steps before an equal division does better than twelve');
    expect((step ** 4).toFixed(2)).toBe('1.26');
    expect(Math.round(400 - cents(5 / 4))).toBe(14);
    says('semitone', 'four equal steps give 1.26, about 14 hundredths of a semitone too wide');
    expect(12 / 100).toBeCloseTo(1 / 8, 1);
    expect((880 * (step - 1)).toFixed(0)).toBe('52');
    expect(answerTo('semitone', 'One semitone up from 440 Hz')).toBe('About 52 Hz');
    expect((step ** 2).toFixed(2)).toBe('1.12');
    expect(answerTo('semitone', 'Two semitones up')).toBe('1.12');
  });

  it('intervals and cents', () => {
    expect(answerTo('interval', 'How many semitones is it from C')).toBe(String(67 - 60));
    // Harmonics shared between two notes, among the first eight units of the lower one.
    const shared = (up: number, down: number) =>
      Array.from({ length: 200 }, (_, i) => (i + 1) * (up / down)).filter(
        (f) => f <= 200 && Math.abs(f - Math.round(f)) < 1e-9,
      ).length;
    const [octave, fifth, fourth, third, minor] = [
      shared(2, 1),
      shared(3, 2),
      shared(4, 3),
      shared(5, 4),
      shared(6, 5),
    ];
    expect(octave! > fifth! && fifth! > fourth! && fourth! > third! && third! > minor!).toBe(true);
    expect(answerTo('interval', 'Which pair of notes shares')).toContain('2 to 1');
    expect(Math.round(100 * (2 ** (1 / 12) - 1))).toBe(6);
    expect(Math.round(1000 * (2 ** (1 / 12) - 1))).toBe(59);
    says('cents', 'A semitone at 100 Hz is 6 Hz wide', 'At 1000 Hz it is 60');
    expect(cents(105 / 100)).toBeGreaterThan(80); // "nearly a whole semitone"
    expect(cents(1005 / 1000)).toBeLessThan(10); // "less than a tenth"
    expect(octaves(1.5).toFixed(3)).toBe('0.585');
    expect(Math.round(cents(1.5))).toBe(702);
    says('cents', '0.585 of a doubling: 702 cents', 'The piano’s is 700');
    expect(cents(110 / 100)).toBeGreaterThan(160); // "well over a semitone"
    expect(Math.round(cents(2010 / 2000))).toBe(9);
    says('cents', 'about 9 cents');
  });

  it('keys and staff', () => {
    expect(5 * 2 + 2 * 1).toBe(12);
    // A full piano runs from A0 (21) to C8, a keyboard of 61 keys usually from C2 (36).
    const cs = (lowest: number) =>
      Array.from({ length: 9 }, (_, i) => 12 * (i + 1)).filter((m) => m >= lowest);
    expect(cs(21).indexOf(60) + 1).toBe(4);
    expect(cs(36).indexOf(60) + 1).toBe(3);
    says('keyboard', 'the fourth C from the left', 'the third C from the left');
    expect(answerTo('keyboard', 'How many semitones is it from F')).toBe(String(71 - 65));
  });

  it('loud and soft: what the steps of the app come to, and ten decibels for twice as loud', () => {
    const { pp, p, f, ff } = LETTERS_OF_LOUDNESS;
    const power = (decibels: number) => 10 ** (decibels / 10);
    expect(Math.round(power(ff - pp))).toBe(32);
    expect(answerTo('loudness', 'If each step doubles')).toBe(`${Math.round(power(f - p))} times`);
    expect(2 ** ((ff - pp) / 10)).toBeCloseTo(2.83, 2);
    says('loudness', 'ff sounds not quite three times as loud as pp');
  });

  it('beats, bars and note lengths', () => {
    expect(60 / 80).toBe(0.75);
    expect((60 / 116).toFixed(2)).toBe('0.52');
    says('beat', 'At 80 it is three quarters of a second, and at 116 about 0.52');
    expect(answerTo('beat', 'At 120 beats a minute')).toBe('Half a second');
    expect(answerTo('beat', 'At 75 beats a minute')).toBe(`${60 / 75} seconds`);
    expect(60 / 0.6).toBeCloseTo(100, 6);
    says(
      'beat',
      'That is 100 beats a minute',
      'That is 240 beats a minute'.replace('is', 'would be'),
    );
    expect(answerTo('note-values', 'A quarter note is one beat')).toBe(String(2 * 1.5));
    expect(answerTo('note-values', 'How many eighth notes last')).toBe(String((1 * 1.5) / 0.5));
    expect(answerTo('note-values', 'A bar of 4/4 holds a half note')).toContain('One beat');
    expect(answerTo('tie', 'A half note is tied')).toBe('3');
    // Which lengths a dot and halving can write, and which are left out.
    const plain = [4, 2, 1, 0.5];
    const written = new Set([...plain, ...plain.map((n) => n * 1.5)]);
    expect([6, 3, 1.5].every((n) => written.has(n))).toBe(true);
    expect([5, 2.5].some((n) => written.has(n))).toBe(false);
    says('tie', '5, for one, and two and a half');
  });

  it('swing, lateness, flow and strumming', () => {
    expect(67 / 33).toBeCloseTo(2, 1);
    expect(75 / 25).toBe(3);
    expect(60 / 40).toBe(1.5);
    says('swing', 'At 75 percent it is three to one', 'That is 60 percent against 40');
    expect(60 / 200).toBeCloseTo(0.3, 6);
    expect(60 / 300).toBeCloseTo(0.2, 6);
    says(
      'swing',
      'At 200 beats a minute a beat lasts three tenths',
      'At 300 a beat lasts two tenths',
    );
    expect(Math.round(1000 / 343)).toBe(3);
    expect(10_000 / 343).toBeCloseTo(29, 0);
    says('latency', 'costs about 3 thousandths of a second', 'nearly 30 thousandths late');
    const taps = [85, 92, 88, 90, 87, 91, 89, 93, 86, 89];
    says('latency', 'Ten taps come 85, 92, 88, 90, 87, 91, 89, 93, 86 and 89 thousandths');
    expect(median(taps)).toBe(89);
    expect(Math.max(...taps.map((t) => Math.abs(t - 89)))).toBe(4);
    says('latency', 'here 89', 'never more than 4 either way');
    expect(3.4 / 343).toBeCloseTo(0.01, 3);
    expect(answerTo('latency', 'Sound travels about 343')).toBe('10 thousandths');
    expect(Math.round(60_000 / 90 / 4)).toBe(167);
    expect(answerTo('flow', 'At 90 beats a minute')).toBe('167 thousandths of a second');
    expect(answerTo('flow', 'How many sixteenth-note')).toBe(String(4 * 4));
    expect(2 ** 8).toBe(256);
    says('strum', 'eight times over, is 256');
  });

  it('scales, chords and moving a tune', () => {
    expect(SCALE_STEPS.major).toEqual([2, 2, 1, 2, 2, 2, 1]);
    says('scale', '2 and 2 and 1 and 2 and 2 and 2 and 1: twelve');
    expect(answerTo('mode', 'How many semitones above home')).toBe(
      String(SCALE_STEPS.minor[0]! + SCALE_STEPS.minor[1]!),
    );
    // The chords of the piano against the simple ratios they are close to.
    const near = (midi: number[], parts: number[]) =>
      midi.every((m, i) => Math.abs((m - midi[0]!) * 100 - cents(parts[i]! / parts[0]!)) < 17);
    expect(near([60, 64, 67], [4, 5, 6])).toBe(true);
    expect(near([60, 63, 67], [10, 12, 15])).toBe(true);
    says('mode', 'in the ratio 4 to 5 to 6', 'nearly 10 to 12 to 15');
    says('chord', 'Its major third is 14 hundredths of a semitone too wide');
    expect((200 + 50) / 50).toBe(5);
    expect((300 + 50) / 50).toBe(7);
    says('transpose', '250 and 350, which is 7 to 5');
    expect((2 ** (2 / 12)).toFixed(2)).toBe('1.12');
    expect((2 ** (-3 / 12)).toFixed(2)).toBe('0.84');
    says('transpose', 'Up two semitones is times 1.12', 'Down three is times 0.84');
    expect(17 - 12 + 1).toBe(6);
    says('transpose', 'spans 12 semitones and you have 17, there are six places');
    expect([60, 64, 67].map((m) => (m + 5) % 12)).toEqual([5, 9, 0]); // F, A and C
    expect(answerTo('transpose', 'The notes C, E and G')).toBe('F, A and C');
  });

  it('chords as numbers', () => {
    const { major, minor } = { major: ownChords('major'), minor: ownChords('minor') };
    const inMajor = (names: string) =>
      names.split(' ').map((name) => degreeOf(parseChord(name)!, keyOf('C')));
    // One song in two keys, as the lesson and its demonstration have it.
    const walk = (names: string, tonic: 'C' | 'G') =>
      names.split(' ').map((name) => numeral(degreeOf(parseChord(name)!, keyOf(tonic)), 'major'));
    says('degree', 'In C the song goes C, F, G, C. In G it goes G, C, D, G');
    expect(walk('C F G C', 'C')).toEqual(['I', 'IV', 'V', 'I']);
    expect(walk('G C D G', 'G')).toEqual(['I', 'IV', 'V', 'I']);
    // The seven chords of the white keys.
    expect(major.filter((d) => d.kind === 'major').map((d) => numeral(d, 'major'))).toEqual([
      'I',
      'IV',
      'V',
    ]);
    says('degree', 'Three: C, F and G', 'I, ii, iii, IV, V, vi, vii°');
    expect(major.map((d) => numeral(d, 'major')).join(', ')).toBe('I, ii, iii, IV, V, vi, vii°');
    expect(minor).toHaveLength(7);
    // What each does, from its notes.
    says('degree', 'Near home: iii and vi. Away: ii and IV. Leaning on home: V and vii°');
    const doing = (job: string) =>
      major.filter((d) => jobOf(d, 'major') === job).map((d) => numeral(d, 'major'));
    expect([doing('near'), doing('away'), doing('leans')]).toEqual([
      ['iii', 'vi'],
      ['ii', 'IV'],
      ['V', 'vii°'],
    ]);
    says('degree', 'The V is G B D, and it too shares only one note with home');
    const atHome = (name: string) =>
      parseChord(name)!.pitchClasses.filter((pc) => [0, 4, 7].includes(pc)).length;
    expect(['Am', 'Em', 'F', 'G', 'Bdim'].map(atHome)).toEqual([2, 2, 1, 1, 0]);
    // Counted in the songs that the app has.
    const walks = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).flatMap(
      ({ walk: it }) => (it?.mode === 'major' ? [it.letters] : []),
    );
    const go = (names: string) =>
      walks.filter((letters) => letters.includes(lettersOf(inMajor(names)))).length;
    says(
      'degree',
      `the chords of ${walks.length} old songs in major`,
      `In all ${go('G C')}. From IV straight to I goes a good half of them, ${go('F C')}.`,
    );
    expect(go('G C')).toBe(walks.length);
    expect(go('F C') / walks.length).toBeGreaterThan(0.5);
    expect(go('F C') / walks.length).toBeLessThan(0.6);
    // The questions.
    expect(answerTo('degree', 'Which chord is V in G major')).toBe(
      chordIn({ at: 7, kind: 'major' }, keyOf('G')).symbol,
    );
    const moved = ['I', 'vi', 'IV', 'V'].map(
      (n) => chordIn(readNumeral(n, 'major')!, keyOf('G')).symbol,
    );
    expect(moved).toEqual(['G', 'Em', 'C', 'D']);
    expect(answerTo('degree', 'A song in C goes C, A minor, F, G')).toBe('G, E minor, C, D');
    expect(answerTo('degree', 'Which chord can best stand in')).toBe('vi');
  });

  it('colour, strings and tuning', () => {
    const balance = (f: number[], s: number[]) =>
      f.reduce((a, x, i) => a + x * s[i]!, 0) / s.reduce((a, x) => a + x, 0);
    expect(Math.round(balance([200, 400, 600], [3, 2, 1]))).toBe(333);
    expect(balance([200, 400, 600], [3, 2, 3])).toBe(400);
    says(
      'brightness',
      '600 and 800 and 600 make 2000, shared by 6: 333 Hz',
      '3200 shared by 8: 400 Hz',
    );
    expect(answerTo('brightness', 'A sound has just two harmonics')).toBe(
      `${balance([100, 300], [1, 1])} Hz`,
    );
    const left = (fret: number) => 2 ** (-fret / 12);
    expect(((1 - left(1)) * 100).toFixed(1)).toBe('5.6');
    expect(1 - left(24)).toBeCloseTo(0.75, 9);
    expect(left(12)).toBeCloseTo(0.5, 9);
    says(
      'string',
      'about 5.6 percent *of what is left*',
      'Half the length gives double the frequency',
    );
    expect(Math.round(-12 * Math.log2(2 / 3))).toBe(7);
    expect(Math.round(-12 * Math.log2(3 / 4))).toBe(5);
    expect(answerTo('string', 'The open string sounds at 110 Hz')).toBe(`${110 * 1.5} Hz`);
    says('string', 'That is fret 7', 'three quarters of the length, fret 5');
    const strings = [40, 45, 50, 55, 59, 64];
    const gaps = strings.slice(1).map((m, i) => m - strings[i]!);
    expect(gaps).toEqual([5, 5, 5, 4, 5]);
    says('tuning', 'by 5, 5, 5, 4 and 5 semitones', 'Five fives are 25, one more than two octaves');
    expect(Math.round(hz(40))).toBe(82);
    says('tuning', 'about 82 Hz');
    expect(answerTo('tuning', 'Which pair of neighbouring')).toBe('G and B');
    expect(answerTo('tuning', 'Two strings are meant')).toBe('3 Hz');
  });

  it('breath, ear, and the beginning of a sung note', () => {
    // One centimetre of water more, at the C below middle C.
    expect(Math.round(hz(48))).toBe(131);
    expect(HZ_PER_CM).toBe(4);
    expect(Math.round(cents((hz(48) + HZ_PER_CM) / hz(48)))).toBe(52);
    says(
      'steady',
      '2 to 6 vibrations a second for every centimetre of water. Take 4.',
      'about 131 vibrations a second, that is 52 cents',
    );
    expect(underPush(9).cents).toBeCloseTo(52, 0);
    expect(underPush(8)).toMatchObject({ cents: 0, loudness: 1 });
    expect(20 * Math.log10(underPush(8).loudness / underPush(4).loudness)).toBeCloseTo(10, 6);

    // The ear: what the text says of it holds in general, and not only for the run that is shown.
    expect(EAR_DELAY).toBeGreaterThan(0.104);
    expect(EAR_DELAY).toBeLessThan(0.223);
    says('steady', '104 to 223 thousandths of a second', 'a fifth of a second late');
    const away = (held: number[]) => held.reduce((sum, c) => sum + Math.abs(c), 0) / held.length;
    const usual = (pull: 'none' | 'gentle' | 'hard') =>
      median(Array.from({ length: 60 }, (_, i) => away(heldByEar(pull, i + 1))))!;
    expect(usual('none')).toBeGreaterThan(2.5 * usual('gentle'));
    expect(usual('hard')).toBeGreaterThan(1.4 * usual('gentle'));
    // In the run that is shown the gentle ear never leaves the key it is on, and nothing brings back the one without.
    expect(Math.max(...heldByEar('gentle').map(Math.abs))).toBeLessThan(50);
    expect(Math.abs(heldByEar('none').at(-1)!)).toBeGreaterThan(150);
    const swings = (held: number[]) => held.filter((c, i) => i > 0 && c * held[i - 1]! < 0).length;
    expect(swings(heldByEar('hard'))).toBeGreaterThan(2 * swings(heldByEar('gentle')));

    // "star": how long it takes until there is a pitch.
    expect(Math.round(BEFORE_VOWEL.star * 1000)).toBe(200);
    expect(BEFORE_VOWEL.star / (60 / 120)).toBeCloseTo(0.4, 9);
    says('sung-start', 'takes 200 thousandths of a second', 'that is 40 percent of a beat');
    const rate = 16_000;
    expect(syllable('star', rate).length - syllable('ah', rate).length).toBe(0.2 * rate);
    const loud = (kind: 'key' | 'ah' | 'star', from: number, to: number) => {
      const part = syllable(kind, rate).subarray(from * rate, to * rate);
      return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
    };
    expect(loud('star', 0.13, 0.16)).toBe(0); // the mouth is shut
    // The vowel is what carries: much louder than the hiss before it, which can be heard all the same.
    expect(loud('star', 0.24, 0.3)).toBeGreaterThan(2.5 * loud('star', 0.03, 0.1));
    expect(loud('star', 0.03, 0.1)).toBeGreaterThan(0.05);
    expect(loud('key', 0, 0.02)).toBeGreaterThan(2 * loud('key', 0.12, 0.14));
    expect(answerTo('sung-start', 'Four words')).toBe('“street”');
  });

  it('a breath between two lines, and a line that leaves the beat', () => {
    // "I walked the long way home tonight / to hear the rain come down the street"
    const two = someOf(0, 2);
    const { due } = two.timed;
    const between = someOf(0, 1).timed.due.length;
    const [night, to] = [due[between - 1]!, due[between]!];
    const rest = to.ms - night.ms - night.lengthMs;
    expect([(rest / 1000).toFixed(2), BREATH_MS]).toEqual(['0.42', 700]);
    expect(((BREATH_MS - rest) / 1000).toFixed(2)).toBe('0.28');
    expect(Math.round((night.ms + night.lengthMs - due[0]!.ms) / 1000)).toBe(6);
    expect(two.timed.timeline.bpm).toBe(72);
    says(
      'one-breath',
      'takes six to sing',
      'took them 0.7 seconds',
      'a song at 72 beats a minute',
      'lasts 0.42 seconds',
      'So 0.28 seconds are missing',
    );
    const [inside, next, note] = breathing(two.timed, between, 3);
    const lateBy = (way: typeof next, i: number) => way!.sung[i]!.from - due[i]!.ms;
    expect(lateBy(next, between)).toBeCloseTo(BREATH_MS - rest);
    expect(lateBy(note, between)).toBe(0);
    expect(lateBy(inside, 4)).toBeGreaterThan(400);
    for (const { sung, breath } of [inside!, next!, note!]) {
      // Nobody sings while they breathe, and no syllable begins before the last one has ended.
      const isSilent = sung.map(
        ({ from, to: end }) => end <= breath!.from + 1 || from >= breath!.to - 1,
      );
      expect(isSilent).not.toContain(false);
      const isInTurn = sung.map(
        ({ from, to: end }, i) => end > from && from >= (sung[i - 1]?.to ?? -1e9) - 1,
      );
      expect(isInTurn).not.toContain(false);
    }
    expect(114 / 52).toBeGreaterThan(2);
    expect(answerTo('one-breath', 'At 60 beats a minute')).toBe(
      `${(0.7 - 0.5).toFixed(1)} seconds`,
    );

    // One line, and the word that it leads to.
    const { line, timed } = someOf(1, 1);
    const home = homeOf(timed.due);
    expect(wordAt(line, home)).toBe('street');
    const late = Object.fromEntries(
      freely(timed).map(({ name, sung }) => [
        name,
        sung.map(({ from }, i) => Math.round(from - timed.due[i]!.ms)),
      ]),
    );
    expect(late.written!.every((ms) => ms === 0)).toBe(true);
    expect([late.back![0]! > 300, late.back![home]]).toEqual([true, 0]);
    expect(new Set(late.behind)).toEqual(new Set([late.back![0]]));
    expect(late.slower![home]).toBe(Math.round(timed.timeline.beatMs));
    const steps = (its: number[]) => its.slice(1, home + 1).map((ms, i) => Math.sign(ms - its[i]!));
    expect(new Set(steps(late.back!))).toEqual(new Set([-1]));
    expect(new Set(steps(late.slower!))).toEqual(new Set([1]));
  });

  it('a note between two keys, and the leaps of tahrir', () => {
    const step = 137;
    expect(KARIMI).toEqual([-210, 0, step, 288, 486]);
    const isBetween = (cents: number) => Math.abs(besidePiano(cents).off) >= BETWEEN;
    expect(KARIMI.filter(isBetween)).toEqual([step]);
    expect(KARIMI.filter((c) => Math.abs(besidePiano(c).off) <= 15)).toHaveLength(4);
    expect(marginOf(step, DEFAULT_PREFS.singWithin, 0)).toBe(27);
    expect(DEFAULT_PREFS.singWithin).toBe(50);
    says(
      'between-keys',
      `was ${keysIn(step)} keys higher on average, and from there it was ${keysIn(288 - step)} keys to the next`,
      `4 of these 5 notes lie almost on a piano key. One does not: ${keysIn(step)}.`,
      'To begin with you may be up to 0.5 of a key away',
      `for ${keysIn(step)} it is only 0.3 of a key`,
    );
    says('tahrir', 'only 25 to 80 milliseconds');
    says('tahrir-sung', 'takes at least 100 milliseconds');
    says('tahrir-sung', `4 times as slow, 40 milliseconds become ${40 * 4}`);
    expect(answerTo('tahrir-sung', 'The high note of a leap lasts 40')).toBe('160 milliseconds');
  });

  it('the two halves of the line that is taken apart have one metre', () => {
    const [first, second] = HALVES.map((half) =>
      half.flatMap(({ weight }) => (weight === 'both' ? ['long', 'short'] : [weight])),
    );
    expect(second).toEqual(first);
    // A long syllable takes as much room as two short ones, and the four feet hold them all.
    const room = first!.reduce((sum, weight) => sum + (weight === 'long' ? 2 : 1), 0);
    expect(FEET.reduce((sum, foot) => sum + foot, 0)).toBe(room);
    // What the lesson says of how long they are sung.
    const over = HALVES.map((half) => half.filter(({ seconds }) => seconds > 1).length);
    says(
      'avaz-poem',
      `In the first half ${over[0]} syllables are drawn out for more than 1 second`,
      `In the second half there are ${over[1]}.`,
    );
    const all = HALVES.flat();
    const most = Math.max(...all.map(({ seconds }) => seconds));
    says('avaz-poem', `from 0.2 to ${most.toFixed(1)} seconds`);
    const short = all.filter(({ weight, text }) => weight === 'short' && text !== 'کِ');
    expect(short.every(({ seconds }) => seconds < 0.3)).toBe(true);
  });

  it('what is told in Farsi has the same numbers as the English under it', () => {
    /** Every text in both languages, wherever it stands in a lesson. */
    const pairsIn = (part: unknown): Both[] => {
      if (typeof part !== 'object' || part === null) return [];
      const [fa, en, ...more] = Array.isArray(part) ? (part as unknown[]) : [];
      return typeof fa === 'string' && typeof en === 'string' && more.length === 0 && isFarsi(fa)
        ? [[fa, en]]
        : Object.values(part).flatMap(pairsIn);
    };
    const numbersIn = (text: string) => text.match(/\d+/g) ?? [];
    const pairs = LESSONS.flatMap(({ farsi }) => pairsIn(farsi));
    expect(pairs.length).toBeGreaterThan(150);
    for (const [fa, en] of pairs) {
      const inLatin = fa.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
      for (const n of numbersIn(inLatin)) expect(numbersIn(en), fa).toContain(n);
    }
  });

  it('how the app decides: chances, coin tosses and starts of notes', () => {
    expect(chanceOf(0)).toBe(0.5);
    expect(Math.round(chanceOf(2) * 100)).toBe(88);
    expect(Math.round(chanceOf(-2) * 100)).toBe(12);
    says('model', '0 becomes 50 percent, 2 becomes 88, minus 2 becomes 12');
    expect(Math.round((2 / 3) * 100)).toBe(67);
    says('model', 'is right 67 times in 100');
    expect(20 / 5).toBe(4);
    says('model', 'one number for every five songs', 'With twenty dislikes that makes four');
    // The coin-toss claim, tried on forty different sets of tosses.
    const trials = Array.from({ length: 40 }, (_, i) => coinTossTrial(15, i + 1));
    const mean = (of: 'seen' | 'hidden') => trials.reduce((a, t) => a + t[of], 0) / trials.length;
    expect(mean('seen')).toBeGreaterThan(0.95);
    expect(Math.abs(mean('hidden') - 0.5)).toBeLessThan(0.02);
    expect(12 * 2).toBe(24);
    says('key-estimate', 'Twelve homes times two make 24 patterns');
    // The three sounds of the demonstration: one start, two starts, none.
    const starts = (kind: 'drum' | 'second' | 'hum') => {
      const curve = spectralFlux(makeSound(kind), 16000, { size: 1024, hop: 128 });
      return pickStarts(curve.growth).map((i) => curve.times[i]!);
    };
    expect(starts('drum')).toHaveLength(1);
    expect(starts('drum')[0]).toBeCloseTo(0.5, 1);
    expect(starts('second')).toHaveLength(2);
    expect(starts('second')[1]).toBeCloseTo(0.95, 1);
    expect(starts('hum')).toEqual([]);
  });

  it('what an opening tells: a slip of half a beat, 45 notes, and the wobble of a count', () => {
    expect(180 / 15).toBe(12);
    says('opening', 'three minutes, and you have heard a twelfth of it');
    const slip = (seconds: number) => (0.5 * 60) / seconds;
    expect([15, 10, 5].map(slip)).toEqual([2, 3, 6]);
    says('opening', 'In 15 seconds that makes 2 beats a minute', 'In 5 seconds it makes 6');
    expect(answerTo('opening', 'You count beats for ten seconds')).toBe('Three beats a minute');
    expect(15 * 3).toBe(45);
    says('opening', 'fifteen seconds hold 45 notes');
    // The chord of C, E and G lies in three major keys, and F sharp in one of them.
    const keysWith = (notes: number[]) =>
      Array.from({ length: 12 }, (_, home) => home).filter((home) =>
        notes.every((n) => scalePitchClasses(home, 'major').includes(n)),
      );
    expect(keysWith([0, 4, 7])).toEqual([0, 5, 7]);
    expect(keysWith([0, 4, 7, 6])).toEqual([7]);
    // Heads out of so many tosses: the usual distance from the middle.
    const giveOrTake = (tosses: number) => Math.sqrt(tosses) / 2;
    expect([giveOrTake(100), giveOrTake(400)]).toEqual([5, 10]);
    expect(giveOrTake(400) / 400).toBe(giveOrTake(100) / 100 / 2);
    says('opening', '50 heads, give or take 5', '200, give or take 10', 'from 5 in 100 to 2.5');
    expect(answerTo('opening', 'You have counted over 15 seconds')).toBe(`${15 * 4} seconds`);
    expect(Math.sqrt(1 / 2)).toBeGreaterThan(2 / 3);
    expect(Math.sqrt(1 / 10)).toBeLessThan(1 / 3);
    expect((15 * 120) / 60 / 4).toBe(7.5);
    expect(7 * 15).toBeLessThan(2 * 60);
    says('opening', 'seven and a half bars of four', 'take less than two minutes');
  });

  it('the piece made up for it: tempo and key stand after ten seconds, and the trumpets move the rest', () => {
    const { rate, seconds, trumpets, bpm, pc, mode } = PIECE;
    const meter = new SoundMeter(rate);
    const piece = makePiece();
    expect(piece.length).toBe(seconds * rate);
    expect(piece.reduce((top, x) => Math.max(top, Math.abs(x)), 0)).toBeLessThan(1);
    meter.push(piece);
    // The demonstration reads as it goes along, and that comes to the same.
    const after = (t: number) => meter.read(0, t)!;
    for (const t of [4, 10, trumpets, 25, seconds])
      expect(Math.abs(after(t).tempo!.bpm - bpm), `${t} seconds`).toBeLessThan(0.5);
    const isHome = (t: number) => after(t).key!.pc === pc && after(t).key!.mode === mode;
    expect(isHome(4)).toBe(false);
    for (let t = 7; t <= seconds; t += 1) expect(isHome(t), `${t} seconds`).toBe(true);
    const moved = (of: 'starts' | 'brightness', from: number, to: number) =>
      after(to)[of] / after(from)[of];
    for (const of of ['starts', 'brightness'] as const) {
      expect(moved(of, 10, trumpets), of).toBeCloseTo(1, 1);
      expect(moved(of, trumpets, seconds), of).toBeGreaterThan(1.4);
    }
  });

  it('luck: how wide a gap it makes, and how often it turns something up among twenty things', () => {
    /** Of all ways to deal eight likes over the sixteen songs, how many part them as far. */
    const share = (list: 'wide' | 'small') => {
      const songs = LISTS[list].flat();
      const all = songs.reduce((a, b) => a + b, 0);
      const real = Math.abs(dealt(list, 0).gap);
      let [asFar, ways] = [0, 0];
      const go = (i: number, chosen: number, sum: number) => {
        if (chosen === 8) {
          ways += 1;
          if (Math.abs(sum / 8 - (all - sum) / 8) >= real - 1e-9) asFar += 1;
        } else if (i < 16) {
          go(i + 1, chosen + 1, sum + songs[i]!);
          go(i + 1, chosen, sum);
        }
      };
      go(0, 0, 0);
      expect(ways).toBe(12870);
      return asFar / ways;
    };
    expect(Math.round(share('wide') * 1000)).toBe(5);
    expect(share('small')).toBeGreaterThan(0.5);
    says('luck', 'about 5 times in 1,000', 'in more than half of all deals');
    // What the demonstration deals comes out like all ways there are.
    for (const list of ['wide', 'small'] as const) {
      const real = Math.abs(dealt(list, 0).gap);
      let asFar = 0;
      for (let n = 1; n <= 2000; n += 1)
        if (Math.abs(dealt(list, n).gap) >= real - 1e-9) asFar += 1;
      expect(Math.abs(asFar / 2000 - share(list)), list).toBeLessThan(0.03);
      expect(real % 1, 'a gap that is easy to say').toBe(0);
    }
    expect(DEALS).toBe(2000);
    says('luck', 'It deals your verdicts out 2,000 times');

    expect((0.95 ** 20).toFixed(2)).toBe('0.36');
    says('luck', 'multiplied by itself twenty times is 0.36', 'In the other 64 cases of 100');
    const { reach, outside } = bandOf(14);
    expect(outside).toBeGreaterThan(0.049);
    expect(outside).toBeLessThanOrEqual(0.05);
    const rounds = Array.from({ length: 1000 }, (_, i) => lookAtAll(i + 1));
    const isOut = (x: number) => Math.abs(x - 0.5) > reach + 1e-9;
    expect(rounds.flat().filter(isOut).length / (1000 * THINGS)).toBeCloseTo(outside, 2);
    expect(Math.abs(rounds.filter((r) => r.some(isOut)).length / 1000 - 0.64)).toBeLessThan(0.04);
    // What the app calls clear, a lead, or nothing.
    expect([0.049, 0.051, 0.49, 0.51].map(weightOf)).toEqual(['clear', 'lead', 'lead', 'nothing']);
    says('luck', 'less than 0.05, it calls the finding *clear*', 'Up to one half it is *a lead*');

    // Six records that agree as well as they can, with ten songs on each: luck does it once in 32 times.
    const six = Array.from({ length: 6 }, (_, r) => {
      const songs = Array.from({ length: 10 }, (_, i) => 100 * r + i);
      return r < 3 ? { first: songs, second: [] } : { first: [], second: songs };
    });
    expect(2 ** 6 / 2).toBe(32);
    expect(gapBetween(six, 1, 40_000)!.chance).toBeCloseTo(1 / 32, 2);
    says('luck', '64 ways to fall, and in 2 of them all six agree', '1 in 32');
  });

  it('a slip or a gap: a hundred people, one miss and two', () => {
    // The app is 95 percent sure, and the answer is wrong.
    const one = crowdOf(0.95, false);
    const [slipped, missed] = [95 * BKT_DEFAULT.slip, 5 * (1 - BKT_DEFAULT.guess)];
    expect([slipped, missed]).toEqual([9.5, 3.75]);
    expect(one).toEqual({ know: 95, not: 5, knowLeft: 10, notLeft: 4 });
    expect(Math.round(slipped + missed)).toBe(13);
    expect(slipped / (slipped + missed)).toBeGreaterThan(0.7);
    const [, after] = beliefsAfter(0.95, [false]);
    expect(Math.round(after! * 100)).toBe(75);
    says(
      'gap',
      'Suppose the app is 95 percent sure',
      '95 of them know the note, and 5 do not',
      'about one in ten slips, so 9 or 10 of them get it wrong',
      'about one in four guesses right, so 3 or 4 get it wrong',
      'about 13 wrong answers',
      'about 75 percent',
    );
    // At that point the app calls it a slip, and after the next one a gap.
    const [, , second] = beliefsAfter(0.95, [false, false]);
    expect(after).toBeGreaterThan(GAP_THRESHOLD);
    expect(second).toBeLessThan(GAP_THRESHOLD);

    // Twice in a row, on each side.
    const [knows, not] = [BKT_DEFAULT.slip ** 2, (1 - BKT_DEFAULT.guess) ** 2];
    expect(100 * knows).toBeCloseTo(1, 9);
    expect(answerTo('gap', 'You have known a note')).toContain('probably a slip');
    expect(lessonById('gap')!.steps[2]!.guess!.options[2]).toBe('About 1');
    expect(not).toBeGreaterThan(0.5);
    expect(Math.round(not / knows)).toBe(56);
    expect((1 - BKT_DEFAULT.guess) / BKT_DEFAULT.slip).toBeCloseTo(7.5, 9);
    expect(answerTo('gap', 'Somebody who knows a thing')).toBe('About 56 times as often');
    says(
      'gap',
      'more than half of them',
      'more than fifty times as likely',
      '7.5 times 7.5 is about 56',
    );

    // The bass clef read as the treble: G as E, A as F, B as G.
    const asTreble = ['G2', 'A2', 'B2'].map((name) => {
      const step = staffStep(parseNoteName(name)!, 'bass');
      return noteAtStaffStep(step, 'treble').letter;
    });
    expect(asTreble).toEqual(['E', 'F', 'G']);
    says('gap', 'reads G as E, A as F, and B as G', 'All three are two letters too low');

    // How often a kind of question is right by luck, and when a gap counts as closed.
    const catalog = new Catalog(builtInSongs());
    expect(catalog.bkt('reading.treble.64').guess).toBe(1 / 7);
    expect(catalog.bkt('song.stepping-stones.notes.1-4').guess).toBeLessThan(0.1);
    expect(GAP_DAYS).toBe(2);
    says('gap', 'right one time in seven', 'when it has held on two later days');
  });

  it('a crowd of a hundred stays a hundred, and the curve is the one the app draws its beliefs from', () => {
    for (let belief = 0; belief <= 1; belief += 0.01)
      for (const answer of [null, true, false]) {
        const { know, not, knowLeft, notLeft } = crowdOf(belief, answer);
        expect(know + not).toBe(100);
        expect(knowLeft).toBeLessThanOrEqual(know);
        expect(notLeft).toBeLessThanOrEqual(not);
        if (answer === null) expect([knowLeft, notLeft]).toEqual([know, not]);
      }
    expect(crowdOf(0.5, true)).toEqual({ know: 50, not: 50, knowLeft: 45, notLeft: 13 });
    const answers = [true, false, false, true];
    const beliefs = beliefsAfter(0.3, answers);
    expect(beliefs).toHaveLength(5);
    answers.forEach((isRight, i) =>
      expect(beliefs[i + 1]).toBe(bktUpdate(beliefs[i]!, isRight, BKT_DEFAULT)),
    );
  });

  it('the waits between reviews are the ones the app really uses', async () => {
    const scheduler = await createScheduler();
    const waits = [1, 2, 3, 4, 5, 6].map((n) => forecast(scheduler, n).nextIn);
    expect(waits).toEqual([1, 2, 4, 7, 13, 22]);
    says(
      'spacing',
      'waits 1 day, then 2, 4, 7, 13 and 22',
      `the gaps grow: ${waits.join(', ')} days`,
      'about a 97 percent chance',
    );
    expect(waits.reduce((a, b) => a + b, 0) / 7).toBe(7);
    says('spacing', 'spread over seven weeks');
    // What the demonstration shows: the more reviews, the slower the fading.
    const afterTenDays = [1, 2, 3, 4].map((n) => forecast(scheduler, n).recallAfter(10));
    for (let i = 1; i < afterTenDays.length; i += 1)
      expect(afterTenDays[i]!).toBeGreaterThan(afterTenDays[i - 1]!);
  });
});
