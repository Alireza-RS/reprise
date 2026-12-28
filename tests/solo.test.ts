// A solo voice taken apart: its phrases, the heights the singer keeps to, the
// flips of tahrir, the same voice slower, and an answer held against it. All
// of it with a made-up singer whose every note is known.

import { describe, expect, it } from 'vitest';
import { answerTo, type Met } from '../src/engine/solo/answer';
import { fineLine } from '../src/engine/solo/fine';
import { apart, tahrirIn } from '../src/engine/solo/flips';
import { centsFrom } from '../src/engine/solo/heights';
import { heldIn, longIn } from '../src/engine/solo/notes';
import { isDated, packLine, unpackLine } from '../src/engine/solo/packed';
import { phrasesOf, shortPhrasesOf } from '../src/engine/solo/phrases';
import { slowed } from '../src/engine/solo/slower';
import {
  cutInTwo,
  heldOn,
  joined,
  knownOf,
  movedInto,
  nameOfPhrase,
  phraseOf,
  type Solo,
} from '../src/engine/solo/solo';
import { toneOf } from '../src/engine/solo/tone';
import { toldOf } from '../src/features/solo/words';
import { DARAMAD, SHUR, solo } from './helpers/avaz';
import { RATE, sing, type SungTone } from './helpers/voice';

const HOME = 57.2;
const made = solo(DARAMAD, { home: HOME, singer: { breath: 0.2 } });
const line = fineLine(made.sound, RATE);
const phrases = phrasesOf(line, made.seconds);
const kept: Solo = { title: 'Blue Lamp', added: 0, seconds: made.seconds, phrases };
const known = knownOf(line, kept);
const home = known.home!;

/** The made-up tones of a phrase. */
const tonesIn = (k: number): SungTone[] =>
  made.tones.filter(({ at }) => at >= phrases[k]![0] && at < phrases[k]![1]);

describe('a solo', () => {
  it('is cut where the singer breathes, and its heights are found, wherever they lie', () => {
    expect(phrases).toHaveLength(5);
    expect(Math.abs(home - HOME)).toBeLessThan(0.1);
    const notes = known.notes.flat();
    for (const { at, dur, midi } of made.held) {
      const middle = (at + dur / 2) * 1000;
      const found = notes.find(({ from, to }) => from <= middle && to >= middle);
      expect(Math.abs(found!.midi - midi), `the note at ${at.toFixed(1)} s`).toBeLessThan(0.1);
    }
    // (One rung lies below the home note: the second to last of the ladder, an octave lower.)
    const asked = [SHUR[6]! - 1200, ...SHUR.slice(0, 6)];
    const rungs = known.rungs.map(({ midi }) => centsFrom(home, midi));
    expect(rungs).toHaveLength(asked.length);
    rungs.forEach((cents, i) => expect(Math.abs(cents - asked[i]!)).toBeLessThan(15));
    // To hear one of them there is a note on it that is held, and rather one without tahrir.
    for (const rung of known.rungs) {
      const { from, to, midi } = heldOn(rung, known)!;
      expect(Math.abs(midi - rung.midi)).toBeLessThan(0.25);
      expect(to - from).toBeGreaterThan(300);
      expect(known.flips.some(({ ms }) => ms > from && ms < to)).toBe(false);
    }
  });

  it('has its flips found, every one and no other', () => {
    expect(known.flips).toHaveLength(made.flips.length);
    known.flips.forEach(({ ms, lengthMs, up }, i) => {
      const { at, dur } = made.flips[i]!;
      expect(Math.abs(ms - (at + dur / 2) * 1000)).toBeLessThan(20);
      expect(Math.abs(lengthMs - dur * 1000)).toBeLessThan(16);
      expect(up).toBeGreaterThan(4);
    });
    expect(tahrirIn(known.flips).map(({ count }) => count)).toEqual([6, 13]);
  });

  it('is slowed at the same height, with its flips, and moved as far as it is asked to', () => {
    const [from, to] = phrases[1]!;
    const part = made.sound.slice(from * RATE, to * RATE);
    const its = fineLine(part, RATE);
    for (const { speed, cents } of [
      { speed: 0.5, cents: 0 },
      { speed: 1, cents: -300 },
    ]) {
      const other = slowed(part, RATE, its, { speed, cents });
      expect(Math.abs(other.length * speed - part.length)).toBeLessThan(0.03 * RATE);
      const heard = fineLine(other, RATE);
      const theirs = heldIn(apart(heard).melody);
      for (const { from: begins, to: ends, midi } of heldIn(apart(its).melody)) {
        const middle = (begins + ends) / 2 / speed;
        const found = theirs.find((note) => note.from <= middle && note.to >= middle)!;
        expect(Math.abs(found.midi - midi - cents / 100)).toBeLessThan(0.08);
      }
      expect(apart(heard).flips).toHaveLength(6);
    }
  });

  it('can be cut and joined, moved into a voice, and written down in few bytes', () => {
    const cut = cutInTwo(phrases, 2, line);
    expect(cut).toHaveLength(6);
    expect(cut[2]![1]).toBe(cut[3]![0]);
    // A phrase that nobody touched keeps its name, and with it what was sung of it.
    expect(nameOfPhrase('x', kept, cut[4]!)).toBe(nameOfPhrase('x', kept, phrases[3]!));
    // In a stretch of the recording it is the same phrase as in all of it.
    const placed = { of: 'x', span: phrases[3]!, in: 'shur', by: '' };
    expect(nameOfPhrase('y', { placed }, phrases[3]!)).toBe(nameOfPhrase('x', kept, phrases[3]!));
    expect(joined(cut, 2)).toEqual(phrases);
    expect(joined(phrases, 4)).toEqual(phrases);

    // To be learned, two phrases that hang together without a breath are parted again, and short ones are left alone.
    const long = line.filter(({ ms }) => ms > phrases[2]![0] * 1000);
    const hangs = long.map((point, i) => ({ ...point, ms: long[0]!.ms + 5 * i }));
    const parts = shortPhrasesOf(hangs, hangs.at(-1)!.ms / 1000);
    expect(phrasesOf(hangs, hangs.at(-1)!.ms / 1000)).toHaveLength(1);
    expect(parts.length).toBeGreaterThan(1);
    for (const [from, to] of parts) {
      expect(to - from).toBeGreaterThan(2.4);
      expect(to - from).toBeLessThan(8);
    }
    expect(shortPhrasesOf(line, made.seconds)).toEqual(phrases);

    // The home note comes to lie on a key, and nothing goes further than half an octave.
    const by = movedInto({ low: 43, high: 62 }, known);
    expect(Math.abs(home + by / 100 - Math.round(home + by / 100))).toBeLessThan(0.006);
    expect(Math.abs(by)).toBeLessThanOrEqual(600);

    const bytes = packLine(line);
    expect(bytes.length).toBeLessThan(made.seconds * 610);
    const back = unpackLine(bytes)!;
    expect(back).toHaveLength(line.length);
    back.forEach(({ ms, midi, level }, i) => {
      expect(ms).toBe(line[i]!.ms);
      expect(Math.abs(midi - line[i]!.midi)).toBeLessThan(0.0051);
      expect(level / line[i]!.level).toBeCloseTo(1, 1);
    });
    expect(unpackLine(Uint8Array.of(9, 1, 2, 3))).toBeNull();
    // One that an older ear has made is read all the same: the recording may be gone.
    const old = bytes.with(0, 1);
    expect([isDated(bytes), isDated(old)]).toEqual([false, true]);
    expect(unpackLine(old)).toEqual(back);
    // Where only the line is there, a plain tone follows it.
    const tone = knownOf(fineLine(toneOf(line, made.seconds, RATE), RATE), kept);
    expect(tone.flips.length).toBeGreaterThan(0.9 * made.flips.length);
    expect(Math.abs(tone.home! - home)).toBeLessThan(0.05);
  });
});

describe('the held notes of a phrase', () => {
  it('are those that somebody hears as held: a wavering one is one, and what is only passed is none', () => {
    const note = (from: number, to: number, midi: number) => ({ from, to, midi, spread: 0 });
    const wavers = [note(0, 900, 60), note(1000, 1500, 60.3), note(1560, 1700, 62)];
    expect(longIn(wavers).map(({ from, to }) => [from, to])).toEqual([[0, 1500]]);
    expect(longIn([note(0, 200, 60), note(260, 460, 62)])).toHaveLength(2);
  });
});

describe('an answer', () => {
  // The fourth phrase: 696, 498, 347, 210, 347, 210 cents above the home note.
  const K = 3;
  const how = { rungs: known.rungs, home, moved: 0, within: 50 };
  /** Sings the phrase back, each tone changed, and holds it against the singer's. */
  const answered = (change: (tone: SungTone, k: number) => Partial<SungTone> | null, which = K) => {
    let at = 0.4;
    const tones = tonesIn(which).flatMap((tone, k): SungTone[] => {
      const other = change(tone, k);
      if (!other) return [];
      const one = { ...tone, ...other, at };
      at += one.dur;
      return [one];
    });
    const { melody, flips } = apart(
      fineLine(sing(tones, at + 0.4, { seed: 5, vowel: 'oo' }), RATE),
    );
    const asked = phraseOf(known, phrases[which]!, which);
    return answerTo(asked, { melody, flips, notes: heldIn(melody) }, how);
  };
  const outcomes = (notes: readonly Met[]) => notes.map(({ outcome }) => outcome).join(' ');
  const ALL = 'met met met met met met';

  it('may take its own time, and an octave of its own', () => {
    const slow = answered(({ dur }, k) => ({ dur: dur * [1.6, 0.6, 1.3, 0.7][k % 4]! }))!;
    expect(outcomes(slow.notes)).toBe(ALL);
    expect(Math.abs(slow.octaves)).toBe(0);
    const low = answered(({ midi }) => ({ midi: midi - 12 }))!;
    expect([outcomes(low.notes), low.octaves]).toEqual([ALL, -1]);
    expect(Math.abs(low.by)).toBeLessThan(0.1);
  });

  it('that lies somewhere else as a whole is told apart from wrong notes', () => {
    const high = answered(({ midi }) => ({ midi: midi + 3.3 }))!;
    expect(outcomes(high.notes)).toBe(ALL);
    expect(Math.abs(high.by - 3.3)).toBeLessThan(0.15);
  });

  it('is measured by this singer’s heights: the key of a piano is not good enough there', () => {
    const piano = answered(({ midi }) => ({ midi: HOME + Math.round(midi - HOME) }))!;
    // The singer has 350 and, once more, 357 cents. The nearest keys are 300 and 400.
    expect(outcomes(piano.notes)).toBe('met met low met high met');
    expect(piano.notes.map(({ isPianos }) => isPianos).join(' ')).toBe(
      'false false true false true false',
    );
  });

  it('has a wrong note and a missing one named, and needs a voice to be judged', () => {
    const sharp = answered(({ midi }, k) => ({ midi: midi + (k === 1 ? 0.8 : 0) }))!;
    expect(outcomes(sharp.notes)).toBe('met high met met met met');
    expect(Math.abs(sharp.notes[1]!.off - 80)).toBeLessThan(15);
    const short = answered((_, k) => (k === 1 ? null : {}))!;
    expect(outcomes(short.notes)).toBe('met missing met met met met');
    expect(answered((_, k) => (k < 2 ? {} : null))).toBeNull();
  });

  it('that stops early is judged by what was sung of it', () => {
    // The first phrase: at home, up to 200 and 346 cents, and back again.
    const half = answered((_, k) => (k < 3 ? {} : null), 0)!;
    expect(outcomes(half.notes)).toBe('met met met missing missing');
    expect(half.stopped).toBe(3);
    // Whoever sings on, only not down to the end, did not stop.
    const up = answered(({ midi }, k) => ({ midi: midi + (k === 4 ? 3.4 : 0) }), 0)!;
    expect(up.stopped).toBeNull();
    expect(answered(() => ({}))!.stopped).toBeNull();
  });

  it('is only the same tune somewhere else where most of its steps were right', () => {
    const wild = answered(({ midi }, k) => ({ midi: midi + [1.4, 0.2, 0.8, 1.3, -0.4, 1.1][k]! }))!;
    expect(wild.by).toBe(0);
    expect(wild.met).toBeLessThan(4);
  });

  it('on one single note is no tune, wherever it lies, and it was sung to the end', () => {
    for (const cents of [0, 200, 350, 600]) {
      const hummed = answered(() => ({ midi: home + cents / 100 }), 0)!;
      expect([hummed.isFlat, hummed.taken, hummed.stopped]).toEqual([true, 0, null]);
      const told = toldOf(phraseOf(known, phrases[0]!, 0), hummed);
      expect([told.isRight, told.isElsewhere]).toEqual([false, false]);
      expect(told.more[0]![1]).toMatch(/^You sang all of it on one note/);
    }
  });
});
