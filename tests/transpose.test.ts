import { describe, expect, it } from 'vitest';
import { parseChord } from '../src/engine/music/chords';
import { spelledToMidi, type SpelledNote } from '../src/engine/music/notes';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { parseScore } from '../src/engine/score/score';
import { inForce, keyWith, signatureOf, sounding, type Sheet } from '../src/engine/score/sheet';
import { chordMoved, signatureMoved, transposed } from '../src/engine/score/transpose';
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

  it('keeps the letter of a note that is raised or lowered, wherever it goes', () => {
    // D sharp leads up to E, and E flat down to D. They are one key on the piano and two ideas on paper.
    const pairs = readAbc(`X:1\nM:4/4\nL:1/4\nK:C\nC ^C D ^D|_E E F ^F|G ^G _B B|c _d d c|]`);
    for (let by = -12; by <= 12; by += 1) {
      const moved = transposed(pairs, by);
      const [before, after] = [pairs, moved].map((sheet) =>
        sheet.bars.flatMap((bar) => bar.voices[0]!.map((e) => e.pitches[0]!)),
      );
      const step = (p: SpelledNote) => p.octave * 7 + 'CDEFGAB'.indexOf(p.letter);
      const steps = after!.map((p, i) => step(p) - step(before![i]!));
      // Every note has moved by the same number of lines and spaces.
      expect(new Set(steps).size, `by ${by}`).toBe(1);
      expect(heard(moved).map(([, , , midi]) => midi)).toEqual(
        heard(pairs).map(([, , , midi]) => midi! + by),
      );
    }
    // Three sharps nobody would print: it is called what it is.
    expect(names(transposed(readAbc('X:1\nM:4/4\nL:1/1\nK:C\n^^C|]'), 6))).toEqual(['G#4']);
    // An octave away it is the very same key, however many signs it has.
    expect(signatureOf(transposed(readAbc('X:1\nM:4/4\nL:1/1\nK:C#\nC|]'), -12).key)).toBe(7);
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

  it('takes the key with the fewest signs', () => {
    expect(signatureMoved(0, 1)).toBe(-5);
    expect(signatureMoved(0, 6)).toBe(6);
    expect(signatureMoved(-1, 6)).toBe(5);
    // Six sharps and six flats are one key on the piano: the page stays with the signs it had.
    expect(signatureMoved(-4, 10)).toBe(-6);
    expect(signatureMoved(4, 2)).toBe(6);
    expect(signatureMoved(2, -2)).toBe(0);
    for (let s = -7; s <= 7; s += 1)
      for (let n = -12; n <= 12; n += 1) {
        const at = signatureMoved(s, n);
        expect(Math.abs(at)).toBeLessThanOrEqual(6);
        const pc = (k: number) => (((k * 7) % 12) + 12) % 12;
        expect(pc(at)).toBe((((pc(s) + n) % 12) + 12) % 12);
        expect(keyWith(at, 'major')).toBeTruthy();
      }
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
