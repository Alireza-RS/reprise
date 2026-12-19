import { describe, expect, it } from 'vitest';
import { pitchToAbc, spellInKey, writeAbc } from '../src/engine/score/abcwrite';
import { TICKS_PER_QUARTER as Q, parseScore } from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';

const C: { tonic: { letter: 'C'; alter: number }; mode: 'major' } = {
  tonic: { letter: 'C', alter: 0 },
  mode: 'major',
};

describe('ABC writer', () => {
  it('writes pitches in every octave', () => {
    expect(pitchToAbc({ letter: 'C', alter: 0, octave: 4 })).toBe('C');
    expect(pitchToAbc({ letter: 'C', alter: 0, octave: 5 })).toBe('c');
    expect(pitchToAbc({ letter: 'C', alter: 0, octave: 6 })).toBe("c'");
    expect(pitchToAbc({ letter: 'G', alter: 0, octave: 2 })).toBe('G,,');
    expect(pitchToAbc({ letter: 'F', alter: 1, octave: 4 })).toBe('^F');
    expect(pitchToAbc({ letter: 'B', alter: -1, octave: 3 })).toBe('_B,');
    expect(pitchToAbc({ letter: 'E', alter: -0.5, octave: 4 })).toBe('_/E');
  });

  it('spells black keys the way the key does', () => {
    const F = { tonic: { letter: 'F' as const, alter: 0 }, mode: 'major' as const };
    const D = { tonic: { letter: 'D' as const, alter: 0 }, mode: 'major' as const };
    expect(spellInKey(70, F)).toEqual({ letter: 'B', alter: -1, octave: 4 });
    expect(spellInKey(66, D)).toEqual({ letter: 'F', alter: 1, octave: 4 });
    expect(spellInKey(61, F)).toEqual({ letter: 'D', alter: -1, octave: 4 });
    expect(spellInKey(61, D)).toEqual({ letter: 'C', alter: 1, octave: 4 });
  });

  it('round-trips every built-in single-line tune through text and back', () => {
    for (const song of builtInSongs().filter((s) => s.score.voices.length === 1)) {
      const s = song.score;
      const written = writeAbc({
        title: s.title,
        meter: s.meter,
        key: s.key,
        tempoBpm: s.tempoBpm,
        pickupTicks: s.pickupTicks,
        clef: s.voices[0]!.octaveShift === -12 ? 'treble-8' : 'treble',
        notes: s.melody.map((n) => ({
          midi: n.midi - s.voices[0]!.octaveShift,
          startTick: n.startTick,
          durTicks: n.durTicks,
          spelled: n.spelled,
          lyric: n.lyric,
        })),
        chords: s.chordSymbols.map((c) => ({ symbol: c.symbol, startTick: c.startTick })),
      });
      const again = parseScore(written);
      expect(again.warnings, song.id).toEqual([]);
      expect(
        again.melody.map((n) => [n.midi, n.startTick, n.durTicks]),
        song.id,
      ).toEqual(s.melody.map((n) => [n.midi, n.startTick, n.durTicks]));
      expect(
        again.chordSymbols.map((c) => [c.symbol, c.startTick]),
        song.id,
      ).toEqual(s.chordSymbols.map((c) => [c.symbol, c.startTick]));
      expect(
        again.melody.map((n) => n.lyric ?? ''),
        song.id,
      ).toEqual(s.melody.map((n) => n.lyric ?? ''));
      expect(again.signature).toBe(s.signature);
      expect(again.pickupTicks).toBe(s.pickupTicks);
    }
  });

  it('fills gaps with rests, ties notes across bar lines and marks accidentals once per bar', () => {
    const abc = writeAbc({
      title: 'Test',
      meter: { num: 4, den: 4 },
      key: C,
      notes: [
        { midi: 60, startTick: 0, durTicks: Q },
        { midi: 66, startTick: 2 * Q, durTicks: Q }, // F sharp after a one-beat gap
        { midi: 66, startTick: 3 * Q, durTicks: 2 * Q }, // across the bar line
        { midi: 65, startTick: 5 * Q, durTicks: Q / 2 }, // F natural after the tied F sharp
      ],
    });
    const body = abc
      .split('\n')
      .filter((l) => !/^[A-Z]:/.test(l) && l.trim())
      .join(' ');
    // The tied note repeats its sharp after the bar line, so the text is unambiguous, and the natural is then marked.
    expect(body).toContain('C2 z2 ^F2 F2- | ^F2 =F');
    const score = parseScore(abc);
    expect(score.melody.map((n) => [n.midi, n.startTick, n.durTicks])).toEqual([
      [60, 0, Q],
      [66, 2 * Q, Q],
      [66, 3 * Q, 2 * Q],
      [65, 5 * Q, Q / 2],
    ]);
    expect(score.bars.every((b) => b.lengthTicks === b.nominalTicks)).toBe(true);
  });

  it('snaps loose timing to sixteenths and keeps one note at a time', () => {
    const abc = writeAbc({
      title: 'Loose',
      meter: { num: 4, den: 4 },
      key: C,
      notes: [
        { midi: 60, startTick: 30, durTicks: Q + 200 }, // overlaps the next note
        { midi: 62, startTick: Q - 40, durTicks: Q },
        { midi: 64, startTick: 2 * Q + 900, durTicks: Q / 4 },
      ],
    });
    const score = parseScore(abc);
    expect(score.melody.map((n) => [n.midi, n.startTick, n.durTicks])).toEqual([
      [60, 0, Q],
      [62, Q, Q],
      [64, 2 * Q + Q / 4, Q / 4],
    ]);
  });

  it('writes a minor key and flats', () => {
    const abc = writeAbc({
      title: 'Minor',
      meter: { num: 3, den: 4 },
      key: { tonic: { letter: 'D', alter: 0 }, mode: 'minor' },
      notes: [
        { midi: 62, startTick: 0, durTicks: Q },
        { midi: 70, startTick: Q, durTicks: Q },
        { midi: 73, startTick: 2 * Q, durTicks: Q },
      ],
    });
    expect(abc).toContain('K:Dm');
    const score = parseScore(abc);
    expect(score.signature).toBe(-1);
    expect(score.melody.map((n) => n.midi)).toEqual([62, 70, 73]);
    expect(score.melody[1]!.spelled).toEqual({ letter: 'B', alter: -1, octave: 4 });
  });
});
