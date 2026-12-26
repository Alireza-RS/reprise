import { describe, expect, it } from 'vitest';
import { parseChord } from '../src/engine/music/chords';
import { spelledToMidi } from '../src/engine/music/notes';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { parseScore } from '../src/engine/score/score';
import { inForce, signatureOf, sounding, type Sheet } from '../src/engine/score/sheet';
import { chordMoved, transposed } from '../src/engine/score/transpose';
import { madeUpSheet } from './helpers/sheets';

const TUNE = `X:1
T:Up and down
M:4/4
L:1/4
K:G
"G"G A B ^c|"D7/F#"d3 z|"Em"e =f "C"e2|"G"G4|]`;

const heard = (sheet: Sheet) => sounding(sheet).map((n) => [n.voice, n.start, n.dur, n.midi]);
const names = (sheet: Sheet) =>
  sheet.bars.flatMap((bar) =>
    bar.voices.flatMap((events) =>
      events.flatMap((e) =>
        e.pitches.map(
          (p) =>
            `${p.letter}${'b'.repeat(Math.max(0, -p.alter))}${'#'.repeat(Math.max(0, p.alter))}${p.octave}`,
        ),
      ),
    ),
  );
const chords = (sheet: Sheet) =>
  sheet.bars.flatMap((bar) => bar.voices.flatMap((events) => events.flatMap((e) => e.chord ?? [])));

describe('a tune in another key', () => {
  it('keeps its distances, its steps on the staff and what was outside the key', () => {
    const sheet = readAbc(TUNE);
    const lower = transposed(sheet, -2);
    expect(signatureOf(lower.key)).toBe(-1);
    expect(names(lower)).toEqual(['F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'Eb5', 'D5', 'F4']);
    expect(chords(lower)).toEqual(['F', 'C7/E', 'Dm', 'Bb', 'F']);
    // Up a semitone: A flat major rather than G sharp, which would need eight sharps.
    const higher = transposed(sheet, 1);
    expect(signatureOf(higher.key)).toBe(-4);
    expect(names(higher).slice(0, 5)).toEqual(['Ab4', 'Bb4', 'C5', 'D5', 'Eb5']);
    expect(chords(higher)).toEqual(['Ab', 'Eb7/G', 'Fm', 'Db', 'Ab']);
    // An octave changes no name but the number.
    expect(names(transposed(sheet, 12))[0]).toBe('G5');
    expect(transposed(sheet, 12).key).toEqual(sheet.key);
    expect(transposed(sheet, 0)).toBe(sheet);
  });

  it('is the same music, so much higher, whatever is on the page', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const sheet = madeUpSheet(seed);
      for (const by of [-7, -1, 3, 6, 12]) {
        const moved = transposed(sheet, by);
        expect(heard(moved), `${seed} by ${by}`).toEqual(
          heard(sheet).map(([v, s, d, midi]) => [v, s, d, midi! + by]),
        );
        const before = inForce(sheet);
        inForce(moved).forEach(({ key }, b) => {
          expect(key.mode).toBe(before[b]!.key.mode);
          expect(Math.abs(signatureOf(key))).toBeLessThanOrEqual(by === 12 ? 7 : 6);
          const home = (k: typeof key) => spelledToMidi({ ...k.tonic, octave: 4 });
          expect((((home(key) - home(before[b]!.key) - by) % 12) + 12) % 12).toBe(0);
        });
        chords(moved).forEach((chord, i) => {
          const old = parseChord(chords(sheet)[i]!)!;
          const now = parseChord(chord)!;
          expect(now.quality).toBe(old.quality);
          expect((now.root - old.root - by + 24) % 12).toBe(0);
          expect((now.bass - old.bass - by + 24) % 12).toBe(0);
        });
      }
    }
  });

  it('can be written down and practised like any other', () => {
    const score = parseScore(writeSheet(transposed(readAbc(TUNE), -5)).abc);
    expect(score.melody.map((n) => n.midi)).toEqual([62, 64, 66, 68, 69, 71, 72, 71, 62]);
    expect(score.key).toMatchObject({ tonic: { letter: 'D', alter: 0 }, mode: 'major' });
    expect(score.chordSymbols).toHaveLength(5);
  });

  it('leaves words above the staff alone, and gives chords names that people use', () => {
    expect(chordMoved('Slowly', 3)).toBe('Slowly');
    expect(chordMoved('N.C.', 3)).toBe('N.C.');
    expect(chordMoved('F♯m7', 1)).toBe('C#m7');
    // Seven letters further down B flat would be B double flat, and up again F sharp F double sharp.
    expect(chordMoved('Bb', -7)).toBe('A');
    expect(chordMoved('F#/A#', 7)).toBe('G/B');
    expect(chordMoved('A#dim', 0)).toBe('A#dim');
    expect(chordMoved('C#', 3)).toBe('Bb');
    // The last names in either direction that are still in use, and the first that are not.
    expect(chordMoved('C#', 1)).toBe('G#');
    expect(chordMoved('G#', 1)).toBe('Eb');
    expect(chordMoved('Cb', -1)).toBe('Fb');
    expect(chordMoved('Fb', -1)).toBe('A');
  });
});
