import { describe, expect, test } from 'vitest';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import { lineInTime, linesOf } from '../src/engine/voice/lines';
import {
  LIBERTIES,
  phraseOf,
  takenBy,
  verdictOn,
  type Phrase,
  type Way,
} from '../src/engine/voice/phrasing';
import { SyllableEar, type Openness } from '../src/engine/voice/syllables';
import { dueOnTaps, pulseOf } from '../src/engine/voice/tapped';
import { listenTo, passage, RATE, sing, sungAs, type Manner } from './helpers/voice';

const LEAD = 800;
const BPM = 72;
/** A line as they are written: seven short notes that lead to a long one, with a consonant before each. */
const LINE = passage(
  [
    [60, 0.5],
    [64, 1.5],
    [65, 0.5],
    [67, 0.5],
    [65, 0.5],
    [64, 0.5],
    [62, 0.5],
    [60, 3],
  ],
  BPM,
);
const consonants = (i: number) => (i === 0 ? 0 : 70);

/** What the app hears of a sound, in ms from the beginning of the line. */
function opennessOf(sound: Float32Array, lead = LEAD): Openness[] {
  const ear = new SyllableEar(RATE);
  for (let n = 0; n + 512 <= sound.length; n += 512)
    ear.hear(sound.subarray(n, n + 512), ((n + 512) / RATE) * 1000 - lead);
  return ear.heard;
}

/** `stops`: before which note the voice is silent, and for how many ms. */
function given(manner: Manner, isSpoken = false, stops?: [before: number, ms: number]): Phrase {
  const last = LINE.at(-1)!;
  const seconds = (last.ms + last.lengthMs + 2000) / 1000;
  const tones = sungAs(LINE, { apart: consonants, ...manner });
  if (stops) tones[stops[0] - 1]!.dur -= stops[1] / 1000;
  const sound = sing(tones, seconds);
  if (isSpoken) return phraseOf(LINE, opennessOf(sound));
  const points = listenTo(sound).points.map((p) => ({ ...p, ms: p.ms - LEAD }));
  return phraseOf(LINE, opennessOf(sound), { points, notes: LINE, firsts: LINE.map((_, i) => i) });
}

const said = (way: Way, phrase: Phrase, isTimed = true) =>
  verdictOn({ way, phrase, due: LINE, beatMs: 60_000 / BPM, isTimed });

describe('a line of a song, as it was given', () => {
  test('each syllable is heard where it came, whether it was said or sung', () => {
    const lateBy = (i: number) => [0, 180, 220, 160, 120, 60, 0, 0][i]!;
    for (const isSpoken of [true, false]) {
      const { syllables } = given({ lateBy }, isSpoken);
      syllables.forEach(({ late }, i) => {
        expect(Math.abs(late! - lateBy(i) - consonants(i))).toBeLessThan(35);
      });
    }
  });

  test('on the beat, behind it all the way, and with one word that ran ahead', () => {
    const early = (i: number) => -consonants(i);
    expect(said('say', given({ lateBy: early }, true))).toMatchObject({
      correct: true,
      said: 'together',
    });
    expect(said('say', given({ late: 160, lateBy: early }, true)).said).toBe('dragged');
    const one = given({ lateBy: (i) => early(i) - (i === 4 ? 170 : 0) }, true);
    expect(said('say', one)).toMatchObject({ said: 'off', about: 4 });
  });

  test('a breath in the middle is found, and where it was', () => {
    const whole = given({});
    expect(whole.breaths).toEqual([]);
    expect(whole.onOneBreath).toBeGreaterThan(5.5);
    expect(said('breath', whole)).toMatchObject({ correct: true, said: 'one-breath' });
    const cut = given({}, false, [2, 400]);
    expect(said('breath', cut)).toMatchObject({ correct: false, said: 'breathed', about: 2 });
  });

  test('late on purpose is late in the middle, and back with the band at the end', () => {
    const lazy = (i: number) => [150, 260, 300, 260, 200, 120, 40, 0][i]! - consonants(i);
    const free = given({ lateBy: lazy });
    expect(said('late', free)).toMatchObject({ correct: true, said: 'free' });
    // Half a beat late is no wrong note, though another one is written there.
    expect(free.sung).toMatchObject({ right: LINE.length, total: LINE.length });
    expect(said('late', given({ late: 300 })).said).toBe('not-back');
    expect(said('late', given({ lateBy: (i) => -consonants(i) })).said).toBe('not-free');
    // Where nobody knows the delay of the device, the end of the line is what the rest is held against.
    expect(said('late', given({ late: 200, lateBy: lazy }), false).said).toBe('free');
  });

  test('alone, a pace that slows down is told from one that is kept', () => {
    expect(said('alone', given({})).said).toBe('kept');
    const slower = given({ lateBy: (i) => LINE[i]!.ms * 0.09 });
    expect(said('alone', slower).said).toBe('slower');
    expect(slower.slower).toBeCloseTo(0.09, 1);
  });

  test('where hardly anything was heard, nothing is said about it', () => {
    expect(said('band', given({ without: [1, 2, 3, 4, 5, 6] })).said).toBe('unheard');
  });
});

describe('to a record that only the singer hears', () => {
  test('the beat comes from the taps, and the line is found among them', () => {
    // A band that slows down a little, tapped with a finger that is up to 25 ms off. One tap is left out.
    const beatAt = (beat: number) => 830 * beat + beat ** 2;
    const off = [0, 22, -14, 9, -25, 17, -8, 3, 20, -19];
    const taps = Array.from({ length: 21 }, (_, i) => beatAt(i) + off[i % off.length]!);
    taps.splice(9, 1);
    const pulse = pulseOf(taps)!;
    expect(Math.abs(pulse.at(9) - beatAt(9))).toBeLessThan(20);
    // The line begins with the third bar, and is sung behind the beat.
    const written = LINE.map(({ ms, lengthMs }) => ({
      beat: (ms * BPM) / 60_000,
      beats: (lengthMs * BPM) / 60_000,
    }));
    const lazy = [120, 200, 240, 220, 160, 90, 40, 10];
    const tones = written.map(({ beat, beats }, i) => ({
      at: (beatAt(8 + beat) + lazy[i]!) / 1000,
      dur: (beats * 830 * 0.8) / 1000,
      midi: LINE[i]!.midi,
    }));
    const heard = opennessOf(sing(tones, 19), 0);
    const { due } = dueOnTaps(pulse, { syllables: written, beatsPerBar: 4, bpm: BPM }, heard)!;
    expect(Math.abs(due[0]!.ms - beatAt(8))).toBeLessThan(25);
    const { syllables } = phraseOf(due, heard);
    syllables.forEach(({ late }, i) => {
      expect(Math.abs(late! - lazy[i]!)).toBeLessThan(45);
    });
  });
});

describe('the lines of a song', () => {
  const song = builtInSongs().find(({ id }) => id === 'no-reason-to-be-fast')!;

  test('one that begins at the end of a bar is counted from the next one, and shown from its own beat', () => {
    const { timeline, due, firsts, origin, picture } = lineInTime(
      song.score,
      linesOf(song.score)[1]!,
      60,
    );
    expect(due[0]).toEqual({ ms: -500, lengthMs: 500 });
    expect(timeline.onsets[firsts[1]!]!.ms).toBe(0);
    expect(song.score.bars[origin]!.number).toBe(3);
    // It goes on for a beat after the last word.
    const last = due.at(-1)!;
    expect(timeline.beats * 1000 - last.ms - last.lengthMs).toBeGreaterThanOrEqual(700);
    expect(picture.bars.map(({ at, beats }) => [at, beats])).toEqual([
      [-1, 1],
      [0, 4],
      [4, 4],
    ]);
    expect(picture.words[0]).toMatchObject({ word: 'to', at: -0.5 });
  });

  test('the ways to take liberties keep the order of the words, and are back on the last long one', () => {
    for (const { due } of linesOf(song.score).map((line) => lineInTime(song.score, line, 72)))
      for (const way of LIBERTIES) {
        const at = due.map(({ ms }) => takenBy(way, due, 60_000 / 72)(ms));
        expect(at.every((ms, i) => i === 0 || ms - at[i - 1]! > 60)).toBe(true);
        expect(at.at(-1)).toBe(due.at(-1)!.ms);
      }
  });

  test('end where a sentence, a verse and a breath do', () => {
    const lines = linesOf(song.score);
    expect(lines.map(({ words }) => words)).toEqual([
      'I walked the long way home tonight',
      'to hear the rain come down the street,',
      "and ev'ry window had a light,",
      "and ev'ry puddle had a beat.",
      'The last bus passed, I let it go,',
      'I had no reason to be fast.',
      'The slowest roads are good to know:',
      'they make a quiet evening last.',
    ]);
    expect(lines[2]).toMatchObject({ fromBar: 4, toBar: 6 });
  });

  const songOf = (tune: string) =>
    loadSong({
      id: 'x',
      title: 'x',
      source: '',
      origin: 'mine',
      abc: `X:1\nT:x\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\n${tune}`,
    });

  test('where the song goes back, the other ending has the line before it, and all else stands there once', () => {
    const { score } = songOf(
      'G |: c c c c | G4 | A G F E |1 D3 G :|2 C4 |]\n' +
        'w: and one two three four five six se-ven eight nine and ten',
    );
    const lines = linesOf(score);
    expect(lines.map(({ words, fromBar, toBar }) => [words, fromBar, toBar])).toEqual([
      ['and one two three four five', 0, 2],
      ['six seven eight nine', 3, 4],
      ['six seven eight ten', 3, 5],
    ]);
    const { origin, due, picture } = lineInTime(score, lines[2]!, 60);
    // The pickup and four bars have been played, and two of them again.
    expect(origin).toBe(7);
    expect(due.map(({ ms }) => ms)).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(picture.bars.map(({ number }) => number)).toEqual([3, 5]);
  });

  test('without words they end at rests and long notes', () => {
    const { score } = songOf('C D E F | G4 | A G F E | D3 z | C D E F | G4 | F E D D | C4 |]');
    expect(linesOf(score).map(({ fromBar, toBar }) => [fromBar, toBar])).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
    ]);
  });
});
