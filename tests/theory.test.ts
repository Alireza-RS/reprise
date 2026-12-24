import { describe, expect, it } from 'vitest';
import {
  describeStaffStep,
  diatonicIndex,
  isNatural,
  midiToSpelled,
  naturalClef,
  noteAtStaffStep,
  noteName,
  parseNoteName,
  pitchClassName,
  spelledToMidi,
  staffStep,
} from '../src/engine/music/notes';
import {
  inKey,
  keyNameForSignature,
  keySignature,
  relativeKey,
  scaleDegree,
  scaleOffsets,
  scalePitchClasses,
  signatureLetters,
  spellScale,
} from '../src/engine/music/scales';
import { intervalFor, intervalRatio, motionKind } from '../src/engine/music/intervals';
import { chordMatchScore, chordVoicing, parseChord, prettyChord } from '../src/engine/music/chords';

const names = (notes: { letter: string; alter: number }[]) =>
  notes.map((n) => n.letter + (n.alter === 1 ? '#' : n.alter === -1 ? 'b' : '')).join(' ');

describe('note names', () => {
  it('names and parses notes', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(61)).toBe('C♯4');
    expect(noteName(61, { flats: true })).toBe('D♭4');
    expect(noteName(61, { ascii: true })).toBe('C#4');
    expect(noteName(69, { octave: false })).toBe('A');
    expect(pitchClassName(70, { flats: true })).toBe('B♭');
    expect(noteName(21)).toBe('A0');
    expect(noteName(108)).toBe('C8');
    expect(spelledToMidi(parseNoteName('C4')!)).toBe(60);
    expect(spelledToMidi(parseNoteName('f#3')!)).toBe(54);
    expect(spelledToMidi(parseNoteName('Bb')!)).toBe(70);
    expect(spelledToMidi(parseNoteName('E♭5')!)).toBe(75);
    expect(spelledToMidi(parseNoteName('B#3')!)).toBe(60);
    expect(spelledToMidi(parseNoteName('Cb4')!)).toBe(59);
    expect(parseNoteName('H2')).toBeNull();
    expect(parseNoteName('')).toBeNull();
  });

  it('round-trips every piano key', () => {
    for (let m = 21; m <= 108; m++) {
      expect(spelledToMidi(midiToSpelled(m))).toBe(m);
      expect(spelledToMidi(midiToSpelled(m, 'flat'))).toBe(m);
      expect(spelledToMidi(parseNoteName(noteName(m, { ascii: true }))!)).toBe(m);
    }
    expect(isNatural(60)).toBe(true);
    expect(isNatural(61)).toBe(false);
    expect([60, 62, 64, 65, 67, 69, 71].every(isNatural)).toBe(true);
  });

  it('carries quarter tones in the spelling', () => {
    expect(spelledToMidi({ letter: 'E', alter: -0.5, octave: 4 })).toBe(63.5);
    expect(noteName({ letter: 'E', alter: -0.5, octave: 4 })).toBe('E𝄳4');
    expect(noteName({ letter: 'F', alter: 0.5, octave: 4 })).toBe('F𝄲4');
  });
});

describe('staff positions', () => {
  it('places treble-clef notes: lines are E G B D F, spaces F A C E', () => {
    const at = (name: string) => staffStep(parseNoteName(name)!, 'treble');
    expect([at('E4'), at('G4'), at('B4'), at('D5'), at('F5')]).toEqual([0, 2, 4, 6, 8]);
    expect([at('F4'), at('A4'), at('C5'), at('E5')]).toEqual([1, 3, 5, 7]);
    expect(at('C4')).toBe(-2);
    expect(at('D4')).toBe(-1);
    expect(at('A5')).toBe(10);
  });

  it('places bass-clef notes: lines are G B D F A, spaces A C E G', () => {
    const at = (name: string) => staffStep(parseNoteName(name)!, 'bass');
    expect([at('G2'), at('B2'), at('D3'), at('F3'), at('A3')]).toEqual([0, 2, 4, 6, 8]);
    expect([at('A2'), at('C3'), at('E3'), at('G3')]).toEqual([1, 3, 5, 7]);
    expect(at('C4')).toBe(10);
  });

  it('a sharp or flat does not move a note on the staff', () => {
    expect(staffStep(parseNoteName('F#4')!, 'treble')).toBe(
      staffStep(parseNoteName('F4')!, 'treble'),
    );
    expect(diatonicIndex(parseNoteName('Bb3')!)).toBe(diatonicIndex(parseNoteName('B3')!));
  });

  it('inverts and describes positions', () => {
    for (let step = -6; step <= 14; step++) {
      for (const clef of ['treble', 'bass'] as const) {
        expect(staffStep(noteAtStaffStep(step, clef), clef)).toBe(step);
      }
    }
    expect(noteName(noteAtStaffStep(2, 'treble'))).toBe('G4');
    expect(noteName(noteAtStaffStep(6, 'bass'))).toBe('F3');
    expect(describeStaffStep(0)).toBe('the bottom line');
    expect(describeStaffStep(4)).toBe('the middle line');
    expect(describeStaffStep(8)).toBe('the top line');
    expect(describeStaffStep(1)).toBe('the bottom space');
    expect(describeStaffStep(7)).toBe('the top space');
    expect(describeStaffStep(-1)).toBe('the space just below the staff');
    expect(describeStaffStep(-2)).toBe('on one ledger line below the staff');
    expect(describeStaffStep(10)).toBe('on one ledger line above the staff');
    expect(describeStaffStep(-4)).toBe('on 2 ledger lines below the staff');
    expect(describeStaffStep(-3)).toBe('in the space below one ledger line below the staff');
    expect(naturalClef(60)).toBe('treble');
    expect(naturalClef(59)).toBe('bass');
  });
});

describe('scales and keys', () => {
  it('builds major and minor from their step patterns', () => {
    expect(scaleOffsets('major')).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(scaleOffsets('minor')).toEqual([0, 2, 3, 5, 7, 8, 10]);
    expect(scalePitchClasses(0, 'major')).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(scalePitchClasses(9, 'minor')).toEqual([9, 11, 0, 2, 4, 5, 7]);
  });

  it('spells scales with each letter once', () => {
    const k = (letter: string, alter: number, mode: 'major' | 'minor') =>
      names(spellScale({ tonic: { letter: letter as never, alter }, mode }));
    expect(k('C', 0, 'major')).toBe('C D E F G A B');
    expect(k('D', 0, 'major')).toBe('D E F# G A B C#');
    expect(k('F', 0, 'major')).toBe('F G A Bb C D E');
    expect(k('B', -1, 'major')).toBe('Bb C D Eb F G A');
    expect(k('F', 1, 'major')).toBe('F# G# A# B C# D# E#');
    expect(k('A', 0, 'minor')).toBe('A B C D E F G');
    expect(k('D', 0, 'minor')).toBe('D E F G A Bb C');
    expect(k('E', 0, 'minor')).toBe('E F# G A B C D');
  });

  it('knows key signatures', () => {
    const sig = (letter: string, alter: number, mode: 'major' | 'minor') =>
      keySignature({ tonic: { letter: letter as never, alter }, mode });
    expect(sig('C', 0, 'major')).toBe(0);
    expect(sig('G', 0, 'major')).toBe(1);
    expect(sig('D', 0, 'major')).toBe(2);
    expect(sig('F', 0, 'major')).toBe(-1);
    expect(sig('E', -1, 'major')).toBe(-3);
    expect(sig('A', 0, 'minor')).toBe(0);
    expect(sig('E', 0, 'minor')).toBe(1);
    expect(sig('D', 0, 'minor')).toBe(-1);
    expect(signatureLetters(2)).toEqual(['F', 'C']);
    expect(signatureLetters(-3)).toEqual(['B', 'E', 'A']);
    expect(signatureLetters(0)).toEqual([]);
    for (let s = -7; s <= 7; s++) {
      for (const mode of ['major', 'minor'] as const) {
        const parsed = parseNoteName(keyNameForSignature(s, mode))!;
        expect(keySignature({ tonic: parsed, mode })).toBe(s);
      }
    }
  });

  it('pairs relative keys and finds scale degrees', () => {
    const cMajor = { tonic: { letter: 'C' as const, alter: 0 }, mode: 'major' as const };
    expect(relativeKey(cMajor)).toEqual({ tonic: { letter: 'A', alter: 0 }, mode: 'minor' });
    expect(relativeKey(relativeKey(cMajor))).toEqual(cMajor);
    expect(scaleDegree(0, cMajor)).toBe(1);
    expect(scaleDegree(7, cMajor)).toBe(5);
    expect(scaleDegree(6, cMajor)).toBeNull();
    expect(
      inKey({ letter: 'F', alter: 1 }, { tonic: { letter: 'D', alter: 0 }, mode: 'major' }),
    ).toBe(true);
    expect(
      inKey({ letter: 'F', alter: 0 }, { tonic: { letter: 'D', alter: 0 }, mode: 'major' }),
    ).toBe(false);
  });

  it('matches the plan: moving the five-note tune from C to D turns every E into F sharp', () => {
    const d = spellScale({ tonic: { letter: 'D', alter: 0 }, mode: 'major' });
    expect(d[2]).toEqual({ letter: 'F', alter: 1 });
  });
});

describe('intervals', () => {
  it('names distances', () => {
    expect(intervalFor(0).name).toBe('unison');
    expect(intervalFor(4).name).toBe('major third');
    expect(intervalFor(3).short).toBe('m3');
    expect(intervalFor(-7).name).toBe('perfect fifth');
    expect(intervalFor(12).name).toBe('octave');
    expect(intervalFor(16).name).toBe('major third');
    expect(intervalFor(24).name).toBe('octave');
    expect(motionKind(0)).toBe('repeat');
    expect(motionKind(-2)).toBe('step');
    expect(motionKind(1)).toBe('step');
    expect(motionKind(3)).toBe('jump');
    expect(intervalRatio(12)).toBeCloseTo(2, 12);
    expect(intervalRatio(1)).toBeCloseTo(1.0594630943, 9);
    expect(intervalRatio(7)).toBeCloseTo(1.4983, 4);
  });
});

describe('chords', () => {
  it('parses common symbols', () => {
    expect(parseChord('C')!.pitchClasses).toEqual([0, 4, 7]);
    expect(parseChord('G')!.pitchClasses).toEqual([7, 11, 2]);
    expect(parseChord('Am')!.pitchClasses).toEqual([9, 0, 4]);
    expect(parseChord('G7')!.pitchClasses).toEqual([7, 11, 2, 5]);
    expect(parseChord('F♯m7')!.pitchClasses).toEqual([6, 9, 1, 4]);
    expect(parseChord('Bb')!.root).toBe(10);
    expect(parseChord('Cmaj7')!.intervals).toEqual([0, 4, 7, 11]);
    expect(parseChord('Ddim')!.intervals).toEqual([0, 3, 6]);
    expect(parseChord('E7/G♯')!.bass).toBe(8);
    expect(parseChord('E7/G♯')!.root).toBe(4);
    expect(parseChord('N.C.')).toBeNull();
    expect(parseChord('Hm')).toBeNull();
    expect(prettyChord('F#m7')).toBe('F♯m7');
    expect(prettyChord('Bb')).toBe('B♭');
  });

  it('understands every usual way of writing a chord', () => {
    const same: Record<string, string[]> = {
      '0 4 7': ['', 'maj', 'M', 'ma', 'major'],
      '0 3 7': ['m', 'min', '-', 'mi', 'minor'],
      '0 3 6': ['dim', 'o', '°', 'mb5', 'm(b5)'],
      '0 4 8': ['aug', '+', '(#5)'],
      '0 5 7': ['sus4', 'sus', '4'],
      '0 2 7': ['sus2'],
      '0 7': ['5', 'no3', '(no3)', 'omit3'],
      '0 4 7 9': ['6', 'add6', 'M6'],
      '0 3 7 9': ['m6', 'min6', '-6'],
      '0 4 7 10': ['7'],
      '0 4 7 11': ['maj7', 'M7', 'ma7', 'Δ', 'Δ7', '△7', '(maj7)'],
      '0 3 7 10': ['m7', 'min7', '-7', 'mi7'],
      '0 3 6 9': ['dim7', 'o7', '°7'],
      '0 3 6 10': ['m7b5', 'ø', 'ø7', 'm7(b5)', '-7b5', 'm7-5'],
      '0 5 7 10': ['7sus4', '7sus'],
      '0 4 7 10 14': ['9'],
      '0 3 7 10 14': ['m9', '-9'],
      '0 4 7 11 14': ['maj9', 'M9'],
      '0 4 7 14': ['add9', '2', 'add2', '(add9)'],
      '0 3 7 14': ['madd9', 'm(add9)'],
      '0 4 7 10 13': ['7b9', '7-9', '7(b9)'],
      '0 4 7 10 15': ['7#9', '7+9'],
      '0 4 7 10 13 15': ['7b9#9', '7(b9,#9)'],
      '0 4 7 10 14 17': ['11'],
      '0 3 7 10 14 17': ['m11'],
      '0 4 7 10 14 21': ['13'],
      '0 4 7 10 13 21': ['13b9'],
      '0 3 7 11': ['mmaj7', 'm(maj7)', 'mM7', 'm(M7)'],
      '0 4 8 10': ['aug7', '7#5', '+7', '7+', '7+5'],
      '0 4 8 11': ['maj7#5', 'maj7(#5)'],
      '0 4 6 10': ['7b5', '7-5'],
      '0 4 7 10 18': ['7#11'],
      '0 4 7 11 14 18': ['maj9#11'],
      '0 4 7 9 14': ['69', '6/9', '6add9'],
      '0 5 7 10 14': ['9sus4'],
      '0 4 8 10 13 15': ['7alt', 'alt'],
    };
    for (const [tones, names] of Object.entries(same))
      for (const name of names)
        expect(parseChord(`D${name}`)?.intervals.join(' '), `D${name}`).toBe(tones);
    // With a bass of its own, and a six-nine chord is not a six over a nine.
    expect(parseChord('Dm7/C')).toMatchObject({ root: 2, bass: 0, quality: 'm7' });
    expect(parseChord('C6/9')).toMatchObject({ root: 0, bass: 0 });
    expect(parseChord('C6/9/E')).toMatchObject({ root: 0, bass: 4 });
    // Words that begin with a letter of the scale are no chords.
    for (const word of [
      'Fine',
      'Coda',
      'D.C.',
      'Dal segno',
      'Allegro',
      'Bass',
      'Andante',
      'Cmaj7x',
      'C77x',
    ])
      expect(parseChord(word), word).toBeNull();
  });

  it('voices a chord near a centre and scores what is sounding', () => {
    const c = parseChord('C')!;
    const g = parseChord('G')!;
    expect(chordVoicing(c, 48)).toEqual([48, 52, 55]);
    const voiced = chordVoicing(g, 54);
    expect(voiced.map((m) => m % 12)).toEqual([7, 11, 2]);
    expect(Math.abs(voiced[0]! - 54)).toBeLessThanOrEqual(8);
    expect(chordMatchScore([0, 4, 7], c)).toBe(1);
    expect(chordMatchScore([60, 64, 67], c)).toBe(1);
    expect(chordMatchScore([0, 4], c)).toBeCloseTo(2 / 3);
    expect(chordMatchScore([7, 11, 2], c)).toBeLessThan(0.2);
    expect(chordMatchScore([], c)).toBe(0);
    expect(chordMatchScore([0, 4, 7], c)).toBeGreaterThan(chordMatchScore([0, 4, 7], g));
  });
});
