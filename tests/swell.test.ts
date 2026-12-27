import { describe, expect, it } from 'vitest';
import { makeSteady } from '../src/audio/steady';
import { signsBehind, unlessSaid, type Strike } from '../src/engine/files/strengths';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { besides } from '../src/engine/score/edit';
import {
  evened,
  levelBy,
  levelsIn,
  loudLines,
  type LoudSign,
  type Standing,
} from '../src/engine/score/loudness';
import { since } from '../src/engine/score/resume';
import { parseScore } from '../src/engine/score/score';
import { putLetter, putWedge, stretched, wedgeAt } from '../src/engine/score/signs';
import { asPlayed, knownOf, songAsPlayed } from '../src/features/songs/player';

const Q = 20160;
/** Signs in few words: "0-1 p" stands at the note from the first quarter to the second. */
const signs = (...all: string[]): LoudSign[] =>
  all.map((one) => {
    const [, at, until, name] = /^([\d.]+)-([\d.]+) (.+)$/.exec(one)!;
    return { at: Number(at) * Q, until: Number(until) * Q, name: name! };
  });
const lineOf = (...all: string[]) => loudLines([{ staff: 0, loud: signs(...all) }])[0]!;
/** The levels of a note from one quarter to another, each with its place, in quarters. */
const over = (line: ReturnType<typeof lineOf>, from: number, to: number) =>
  levelsIn(line, from * Q, to * Q).map(({ at, level }) => [at / Q, Math.round(level * 10) / 10]);

describe('how loud a page wants to be', () => {
  it('holds from a letter on, and changes evenly under a wedge that leads to the next one', () => {
    const line = lineOf('0-1 p', '4-5 crescendo(', '8-9 crescendo)', '8-9 f');
    expect(over(line, 1, 2)).toEqual([[1, -6]]);
    expect(over(line, 6, 7)).toEqual([
      [6, -1.5],
      [7, 0.8],
    ]);
    // A note that lasts through all of it has every corner.
    expect(over(line, 2, 10)).toEqual([
      [2, -6],
      [4, -6],
      [8, 3],
      [10, 3],
    ]);
  });

  it('goes a little way under a wedge that leads to no letter, and swells under one long note', () => {
    expect(over(lineOf('0-1 p', '1-2 crescendo(', '3-4 crescendo)'), 5, 6)).toEqual([[5, -1]]);
    const long = lineOf(
      '0-4 p',
      '0-4 crescendo(',
      '0-4 crescendo)',
      '0-4 diminuendo(',
      '0-4 diminuendo)',
    );
    expect(over(long, 0, 4)).toEqual([
      [0, -6],
      [2, -1],
      [4, -6],
    ]);
  });

  it('lets a single stroke stand out, for everybody with sfz, for its own voice with an accent', () => {
    const line = lineOf('0-1 p', '2-4 sfz');
    expect(over(line, 2, 4)).toEqual([
      [2, 0],
      [2.5, -6],
      [4, -6],
    ]);
    expect(over(line, 3, 4)).toEqual([[3, -6]]);
    const [first, second] = loudLines([
      { staff: 0, loud: signs('0-1 accent') },
      { staff: 0, loud: signs('0-1 f') },
    ]);
    expect(levelsIn(first!, 0, Q)[0]!.level).toBeCloseTo(5.5);
    expect(levelsIn(second!, 0, Q)[0]!.level).toBeCloseTo(3);
  });

  it('is one thing for both hands of a piano, unless they say different things again and again', () => {
    const level = (voices: Standing[], at: number) =>
      loudLines(voices).map((line) => line && levelsIn(line, at * Q, (at + 1) * Q)[0]!.level);
    const upper = { staff: 1, brace: 0, loud: signs('0-1 p', '8-9 f') };
    const singer = { staff: 0, loud: [] };
    expect(level([singer, upper, { staff: 2, brace: 0, loud: [] }], 9)).toEqual([3, 3, 3]);
    const own = { staff: 2, brace: 0, loud: signs('0-1 pp', '8-9 mp') };
    expect(level([singer, upper, own], 9)).toEqual([3, 3, -3]);
    expect(level([singer], 0)).toEqual([null]);
  });

  it('is evened out, so that a soft page is not hard to hear, and keeps its differences', () => {
    const soft = [-9, -9, -6].map((level) => ({ dur: 1, loud: [{ at: 0, level }] }));
    expect(evened(soft)).toBeGreaterThan(7);
    // One loud moment is not to be more than the loudest there is room for.
    const some = [...soft, { dur: 0.1, loud: [{ at: 0, level: 6 }] }];
    expect(evened(some)).toBe(0);
  });
});

describe('the strokes of a file', () => {
  const bars = Array.from({ length: 8 }, (_, b) => ({ start: b * 4 * Q, length: 4 * Q }));
  const struck = (...forces: number[]): Strike[] =>
    forces.map((force, i) => ({ start: i * Q, end: (i + 1) * Q, force }));
  const read = (notes: Strike[], program?: number, tune = notes) => {
    const { said, isGuess } = signsBehind(
      [{ notes, tune, ...(program === undefined ? {} : { program }) }],
      bars,
    );
    return { isGuess, said: [...said[0]!].map(([at, names]) => `${at / Q} ${names.join(' ')}`) };
  };

  it('give back the letters, the wedge and the accent that LilyPond was given', () => {
    // p, four strokes on their way up, f, and one with an accent.
    const forces = [69, 69, 75, 82, 88, 95, 95, 115, 95];
    expect(read(struck(...forces))).toEqual({
      isGuess: false,
      said: ['0 p', '1 crescendo(', '5 crescendo) f', '7 accent'],
    });
    // The same through an instrument that is kept between a tenth and eight tenths.
    const kept = forces.map((force) => Math.trunc(127 * (0.1 + 0.7 * ((force + 0.5) / 127))));
    expect(read(struck(...kept.slice(0, 7)), 56).said[0]).toBe('0 p');
    // All alike: nothing was said.
    expect(read(struck(90, 90, 90)).said).toEqual([]);
    // A wedge that ends without a letter is as soft there as ppp, by chance. Where ppp stands by itself as well, it is one.
    const faded = [69, 69, 69, 65, 61, 58, 53, 69, 69, 69, 69, 69];
    const fades = ['0 p', '2 diminuendo('];
    expect(read(struck(...faded)).said).toEqual([...fades, '6 diminuendo)', '7 p']);
    expect(read(struck(...faded, 53)).said).toEqual([
      ...fades,
      '6 diminuendo) ppp',
      '7 p',
      '12 ppp',
    ]);
  });

  it('are measured bar by bar where a hand has played them', () => {
    const [soft, hard] = [
      [51, 57, 53, 59],
      [98, 103, 99, 107],
    ];
    const { isGuess, said } = read(struck(...soft!, ...soft!, ...soft!, ...hard!, ...hard!));
    expect(isGuess).toBe(true);
    expect(said).toEqual(['12 ff']);
  });

  it('are not said twice for the two hands of a piano', () => {
    const right = new Map([
      [0, ['p', 'crescendo(']],
      [4 * Q, ['crescendo)', 'f']],
    ]);
    const left = new Map([
      [Q, ['crescendo(']],
      [4 * Q, ['crescendo)', 'f', 'accent']],
      [8 * Q, ['pp']],
    ]);
    expect([...unlessSaid(left, right)]).toEqual([
      [4 * Q, ['accent']],
      [8 * Q, ['pp']],
    ]);
  });
});

/** Made up: an organ that holds one note through a wedge, and a piano that strikes on. */
const DUO = [
  'X:1',
  'T:Made up to swell',
  'M:4/4',
  'L:1/4',
  'Q:1/4=60',
  '%%score 1 2',
  'K:C',
  'V:1 name="Organ"',
  'V:2 name="Piano" clef=bass',
  '[V:1] !pp!!crescendo(!c4- | c4 | !crescendo)!!ff!c4 | c4 |]',
  '[V:2] C,2 G,,2 | C,4 | C,4 | C,4 |]',
  '',
].join('\n');

describe('a page that is played', () => {
  it('has a held note grow while it sounds, and a struck key as loud as its moment', () => {
    const { events, parts } = asPlayed(readAbc(DUO));
    const [held, after] = events.filter(({ lane }) => lane === 0);
    expect(held!.how!.swell!.at(-1)!.times).toBeGreaterThan(4);
    expect(held!.how!.swell!.at(-1)!.at).toBeLessThanOrEqual(held!.dur);
    expect(after!.how!.gain! / held!.how!.gain!).toBeGreaterThan(4);
    const keys = events.filter(({ lane }) => lane === 1);
    expect(keys.every(({ how }) => !how!.swell)).toBe(true);
    expect(keys.at(-1)!.how!.gain! / keys[0]!.how!.gain!).toBeGreaterThan(4);
    // Its block in the picture is thin where it begins and thick where it ends.
    const { loud } = parts[0]!.spots[0]!;
    expect(loud!.at(-1)!.level - loud![0]!.level).toBeCloseTo(15, 0);
    // The song that is kept has the same signs, and is played alike.
    const kept = parseScore(writeSheet(readAbc(DUO)).abc);
    const known = knownOf({ score: kept, instrument: 'keys' });
    const song = songAsPlayed(known).events.filter(({ lane }) => lane === 0);
    expect(song[0]!.how!.swell!.at(-1)!.times).toBeCloseTo(held!.how!.swell!.at(-1)!.times);
  });

  it('goes on as loud as it was when it is taken up in the middle of a note', () => {
    const swell = [
      { at: 4, times: 4 },
      { at: 6, times: 2 },
    ];
    const [left] = since([{ at: 0, dur: 6, how: { gain: 0.1, swell } }], 2);
    expect(left!.how.swell).toEqual([
      { at: 2, times: 2 },
      { at: 4, times: 1 },
    ]);
    // (Twice as loud as at its beginning, and a little softer because it is struck anew.)
    expect(left!.how.gain).toBeGreaterThan(0.1);
    expect(levelBy([{ at: 0, level: -6 }], 3)).toBe(-6);
  });
});

describe('a stretch of a recording that runs round', () => {
  it('no longer pulses, and keeps what the player’s hand does', () => {
    const rate = 8000;
    // Made up: two seconds, half as loud in the middle as at the ends, and swaying six times a second.
    const long = 2 * rate;
    const x = Float32Array.from({ length: rate + long }, (_, i) => {
      const t = (i - rate) / rate;
      const slow = 0.75 + 0.25 * Math.cos(Math.PI * t);
      return slow * (1 + 0.2 * Math.sin(12 * Math.PI * t)) * Math.sin(2 * Math.PI * 200 * t);
    });
    const loud = (at: number, seconds: number) => {
      const part = x.subarray(rate + at * rate, rate + (at + seconds) * rate);
      return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
    };
    expect(loud(0, 1 / 6) / loud(1 - 1 / 12, 1 / 6)).toBeGreaterThan(1.9);
    makeSteady(x, rate, rate, rate + long);
    expect(loud(0, 1 / 6) / loud(1 - 1 / 12, 1 / 6)).toBeLessThan(1.15);
    // One sway: loud in its first half and soft in its second.
    expect(loud(1, 1 / 12) / loud(1 + 1 / 12, 1 / 12)).toBeGreaterThan(1.2);
    // It goes on where it came from: no step at the beginning of the stretch, and none at its end.
    const step = (a: number, b: number) => Math.abs(x[a]! - x[b]!);
    expect(step(rate - 1, rate)).toBeLessThan(0.2);
  });
});

describe('signs that are put on a page by hand', () => {
  const sheet = readAbc('X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n');
  const at = { voice: 0, bar: 0, event: 1 };
  const text = (of: typeof sheet) =>
    writeSheet(of, { bare: true }).abc.split('\n').slice(-2, -1)[0]!;

  it('are a letter that is there or not, and a wedge that can be made longer', () => {
    const letter = putLetter(putLetter(sheet, at, 'f'), at, 'p');
    expect(text(letter)).toContain('C2 !p!D2 E2');
    expect(text(putLetter(letter, at, 'p'))).not.toContain('!');
    // Under one note first, then over two, as far as to the next.
    const alone = putWedge(letter, at, true);
    expect(text(alone)).toContain('!p!!crescendo(!!crescendo)!D2 E2');
    const two = stretched(alone, wedgeAt(alone, at)!, 1)!;
    expect(text(two)).toContain('!p!!crescendo(!D2 E2 !crescendo)!F2');
    const inside = besides(two, at, 1)!;
    expect(wedgeAt(two, inside)).toMatchObject({ grows: true, from: at });
    expect(text(putWedge(two, inside, false))).toContain('!p!!diminuendo(!D2 E2 !diminuendo)!F2');
    expect(text(putWedge(two, inside, true))).toBe(text(letter));
    expect(text(stretched(two, wedgeAt(two, at)!, -1)!)).toBe(text(alone));
    expect(stretched(alone, wedgeAt(alone, at)!, -1)).toBeNull();
    expect(wedgeAt(two, { voice: 0, bar: 1, event: 0 })).toBeNull();
  });
});
