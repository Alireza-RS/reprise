import abcjs from 'abcjs';
import { describe, expect, it } from 'vitest';
import {
  TICKS_PER_QUARTER,
  TICKS_PER_WHOLE,
  ScoreError,
  barIndexAt,
  beatTicksFor,
  chordAt,
  melodyInBars,
  melodyRange,
  parseScore,
  performAllNotes,
  performVoice,
  performanceTicks,
  ticksToBeats,
  ticksToSeconds,
  unrollRepeats,
  type ScoreBar,
} from '../src/engine/score/score';

const Q = TICKS_PER_QUARTER;

/** What abcjs's own playback data says: [midi, start in ticks, duration in ticks] per voice. */
function abcjsTracks(abc: string): [number, number, number][][] {
  const tune = abcjs.parseOnly(abc)[0] as unknown as {
    setUpAudio(): {
      tracks: {
        cmd: string;
        pitch: number;
        start: number;
        duration: number;
        startChar?: number;
        cents?: number;
      }[][];
    };
  };
  return tune
    .setUpAudio()
    .tracks.map((track) =>
      track
        .filter((e) => e.cmd === 'note' && e.startChar !== undefined)
        .map(
          (e) =>
            [
              e.pitch + (e.cents ?? 0) / 100,
              Math.round(e.start * TICKS_PER_WHOLE),
              Math.round(e.duration * TICKS_PER_WHOLE),
            ] as [number, number, number],
        ),
    )
    .filter((track) => track.length > 0);
}

function ours(abc: string): [number, number, number][][] {
  const score = parseScore(abc);
  return score.voices.map((_, v) =>
    performAllNotes(score, v).map(
      (p) => [p.note.midi, p.startTick, p.note.durTicks] as [number, number, number],
    ),
  );
}

const sortTrack = (t: [number, number, number][]) =>
  [...t].sort((a, b) => a[1] - b[1] || a[0] - b[0]);

function expectSameAsAbcjs(abc: string) {
  const theirs = abcjsTracks(abc);
  const mine = ours(abc);
  expect(mine.length).toBe(theirs.length);
  for (let v = 0; v < theirs.length; v++) {
    const a = sortTrack(mine[v]!);
    const b = sortTrack(theirs[v]!);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < b.length; i++) {
      expect(a[i]![0], `voice ${v} note ${i} pitch`).toBe(b[i]![0]);
      // abcjs rounds times to six decimals of a whole note; allow that much.
      expect(Math.abs(a[i]![1] - b[i]![1]), `voice ${v} note ${i} start`).toBeLessThanOrEqual(1);
      expect(Math.abs(a[i]![2] - b[i]![2]), `voice ${v} note ${i} length`).toBeLessThanOrEqual(1);
    }
  }
}

// An original five-note exercise written for these tests.
const FIVE = `X:1
T:Five-note study
M:4/4
L:1/4
Q:1/4=116
K:C
"C" C3 C | C C D E | "G" D4- | D4 |
G3 F | E2 D2 | "C" F3 E | D2 C2 |]
`;

describe('parseScore: the basics', () => {
  const score = parseScore(FIVE);

  it('reads the header', () => {
    expect(score.title).toBe('Five-note study');
    expect(score.meter).toEqual({ num: 4, den: 4 });
    expect(score.tempoBpm).toBe(116);
    expect(score.tempoGiven).toBe(true);
    expect(score.key).toEqual({ tonic: { letter: 'C', alter: 0 }, mode: 'major' });
    expect(score.signature).toBe(0);
    expect(score.beatTicks).toBe(Q);
    expect(score.barTicks).toBe(4 * Q);
    expect(score.pickupTicks).toBe(0);
  });

  it('counts bars and merges ties', () => {
    expect(score.barCount).toBe(8);
    expect(score.bars.map((b) => b.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(score.bars.every((b) => b.lengthTicks === 4 * Q)).toBe(true);
    expect(score.totalTicks).toBe(32 * Q);
    // 2 + 4 + 1 (tied over two bars) + 2 + 2 + 2 + 2 = 15 notes
    expect(score.melody.length).toBe(15);
    const tied = score.melody[6]!;
    expect(tied.midi).toBe(62);
    expect(tied.bar).toBe(3);
    expect(tied.durTicks).toBe(8 * Q);
    expect(tied.tiedChars.length).toBe(1);
  });

  it('gives every note its pitch, place and spelling', () => {
    expect(score.melody.map((n) => n.midi)).toEqual([
      60, 60, 60, 60, 62, 64, 62, 67, 65, 64, 62, 65, 64, 62, 60,
    ]);
    expect([...new Set(score.melody.map((n) => n.midi))].sort()).toEqual([60, 62, 64, 65, 67]);
    const first = score.melody[0]!;
    expect(first.spelled).toEqual({ letter: 'C', alter: 0, octave: 4 });
    expect(first.clef).toBe('treble');
    expect(first.staffStep).toBe(-2);
    expect(first.durTicks).toBe(3 * Q);
    expect(first.bar).toBe(1);
    expect(first.tickInBar).toBe(0);
    expect(score.melody[1]!.tickInBar).toBe(3 * Q);
    expect(FIVE.slice(first.startChar, first.endChar).trim()).toBe('"C" C3');
    expect(score.melody.map((n) => n.id)).toEqual(score.melody.map((_, i) => i));
  });

  it('keeps chord symbols with their place', () => {
    expect(score.chordSymbols.map((c) => [c.symbol, c.bar, c.tickInBar])).toEqual([
      ['C', 1, 0],
      ['G', 3, 0],
      ['C', 7, 0],
    ]);
    expect(chordAt(score, 0)!.symbol).toBe('C');
    expect(chordAt(score, 9 * Q)!.symbol).toBe('G');
    expect(chordAt(score, 31 * Q)!.symbol).toBe('C');
  });

  it('converts time', () => {
    expect(ticksToBeats(score, 6 * Q)).toBe(6);
    expect(ticksToSeconds(score, 4 * Q)).toBeCloseTo((4 * 60) / 116, 9);
    expect(ticksToSeconds(score, 4 * Q, 60)).toBeCloseTo(4, 9);
    expect(performanceTicks(score)).toBe(32 * Q);
    expect(melodyRange(score)).toEqual({ low: 60, high: 67 });
    expect(melodyInBars(score, 5, 6).map((n) => n.midi)).toEqual([67, 65, 64, 62]);
    expect(barIndexAt(score, 0)).toBe(0);
    expect(barIndexAt(score, 4 * Q)).toBe(1);
    expect(barIndexAt(score, 4 * Q - 1)).toBe(0);
    expect(barIndexAt(score, 999 * Q)).toBe(7);
  });

  it('matches abcjs playback data', () => {
    expectSameAsAbcjs(FIVE);
  });

  it('refuses text without notes', () => {
    expect(() => parseScore('X:1\nT:Empty\nK:C\n')).toThrow(ScoreError);
    expect(() => parseScore('')).toThrow(ScoreError);
  });
});

describe('parseScore: keys and accidentals', () => {
  it('applies the key signature to every octave', () => {
    const s = parseScore('X:1\nM:4/4\nL:1/4\nK:D\nF f C c |]\n');
    expect(s.melody.map((n) => n.midi)).toEqual([66, 78, 61, 73]);
    expect(s.signature).toBe(2);
    expect(s.melody[0]!.spelled).toEqual({ letter: 'F', alter: 1, octave: 4 });
  });

  it('keeps an accidental for the rest of the bar, at that height only', () => {
    const s = parseScore('X:1\nM:4/4\nL:1/4\nK:C\n^F F f =F | F F _B B |]\n');
    expect(s.melody.map((n) => n.midi)).toEqual([66, 66, 77, 65, 65, 65, 70, 70]);
    expectSameAsAbcjs('X:1\nM:4/4\nL:1/4\nK:C\n^F F f =F | F F _B B |]\n');
  });

  it('reads minor keys, flats and double accidentals', () => {
    const abc = 'X:1\nM:4/4\nL:1/4\nK:Dm\nD E F G | A B ^c d | ^^F __B =B z |]\n';
    const s = parseScore(abc);
    expect(s.key.mode).toBe('minor');
    expect(s.signature).toBe(-1);
    expect(s.melody.slice(0, 8).map((n) => n.midi)).toEqual([62, 64, 65, 67, 69, 70, 73, 74]);
    expect(s.melody.slice(8).map((n) => n.midi)).toEqual([67, 69, 71]);
    expectSameAsAbcjs(abc);
  });

  it('follows a change of key in mid-tune', () => {
    const abc = 'X:1\nM:4/4\nL:1/4\nK:C\nF G A B |\nK:G\nF G A B |\nK:F\nF G A B |]\n';
    const s = parseScore(abc);
    expect(s.melody.map((n) => n.midi)).toEqual([65, 67, 69, 71, 66, 67, 69, 71, 65, 67, 69, 70]);
    expectSameAsAbcjs(abc);
  });

  it('keeps quarter tones as fractions of a semitone', () => {
    const abc = 'X:1\nM:4/4\nL:1/4\nK:C\nD ^/D _/E =E | E2 z2 |]\n';
    const s = parseScore(abc);
    expect(s.melody.map((n) => n.midi)).toEqual([62, 62.5, 63.5, 64, 64]);
    expect(s.melody[2]!.spelled).toEqual({ letter: 'E', alter: -0.5, octave: 4 });
    expectSameAsAbcjs(abc);
  });
});

describe('parseScore: rhythm', () => {
  it('reads dotted notes, broken rhythm, short notes and rests', () => {
    const abc = 'X:1\nM:4/4\nL:1/8\nK:C\nC3 D E2 z2 | c>d c<d c/d/e/f/ g2 | z8 |]\n';
    const s = parseScore(abc);
    expect(s.melody.slice(0, 3).map((n) => n.durTicks)).toEqual([(3 * Q) / 2, Q / 2, Q]);
    expect(s.voices[0]!.rests.map((r) => [r.bar, r.tickInBar, r.durTicks])).toEqual([
      [1, 3 * Q, Q],
      [3, 0, 4 * Q],
    ]);
    expect(s.melody[3]!.durTicks).toBe((3 * Q) / 4);
    expect(s.melody[4]!.durTicks).toBe(Q / 4);
    expectSameAsAbcjs(abc);
  });

  it('counts triplets exactly', () => {
    const abc = 'X:1\nM:4/4\nL:1/8\nK:C\n(3CDE (3FGA c2 (3d2e2f2 |]\n';
    const s = parseScore(abc);
    expect(s.melody.slice(0, 3).map((n) => n.durTicks)).toEqual([Q / 3, Q / 3, Q / 3]);
    expect(s.melody.slice(0, 7).map((n) => n.startTick)).toEqual([
      0,
      Q / 3,
      (2 * Q) / 3,
      Q,
      (4 * Q) / 3,
      (5 * Q) / 3,
      2 * Q,
    ]);
    expect(s.melody.slice(7).map((n) => n.durTicks)).toEqual([
      (2 * Q) / 3,
      (2 * Q) / 3,
      (2 * Q) / 3,
    ]);
    expect(s.totalTicks).toBe(5 * Q);
    expectSameAsAbcjs(abc);
  });

  it('knows compound time: 6/8 has two dotted-quarter beats', () => {
    const abc = 'X:1\nM:6/8\nL:1/8\nQ:3/8=80\nK:G\nD | G2 A B2 c | d3 d2 z |]\n';
    const s = parseScore(abc);
    expect(s.meter).toEqual({ num: 6, den: 8 });
    expect(s.beatTicks).toBe((3 * Q) / 2);
    expect(s.barTicks).toBe(3 * Q);
    expect(s.tempoBpm).toBe(80);
    expect(s.pickupTicks).toBe(Q / 2);
    expect(s.bars.map((b) => b.number)).toEqual([0, 1, 2]);
    expect(s.melody[0]!.bar).toBe(0);
    expect(s.melody[1]!.bar).toBe(1);
    expect(s.barCount).toBe(2);
    expect(beatTicksFor({ num: 3, den: 4 })).toBe(Q);
    expect(beatTicksFor({ num: 2, den: 2 })).toBe(2 * Q);
    expect(beatTicksFor({ num: 9, den: 8 })).toBe((3 * Q) / 2);
    expectSameAsAbcjs(abc);
  });

  it('uses a default tempo when none is marked', () => {
    const s = parseScore('X:1\nM:3/4\nL:1/4\nK:C\nC D E |]\n');
    expect(s.tempoGiven).toBe(false);
    expect(s.tempoBpm).toBe(100);
    expect(s.meter).toEqual({ num: 3, den: 4 });
  });

  it('handles a final bar without a closing barline and common-time signs', () => {
    const s = parseScore('X:1\nM:C\nL:1/4\nK:C\nC D E F | G A B c');
    expect(s.meter).toEqual({ num: 4, den: 4 });
    expect(s.barCount).toBe(2);
    expect(s.melody.at(-1)!.bar).toBe(2);
  });
});

describe('parseScore: repeats and endings', () => {
  const bar = (over: Partial<ScoreBar>): ScoreBar => ({
    number: 1,
    startTick: 0,
    lengthTicks: 4 * Q,
    nominalTicks: 4 * Q,
    startRepeat: false,
    endRepeat: false,
    double: false,
    endings: null,
    ...over,
  });

  it('unrolls a plain repeat', () => {
    expect(unrollRepeats([bar({ startRepeat: true }), bar({ endRepeat: true }), bar({})])).toEqual([
      0, 1, 0, 1, 2,
    ]);
    expect(unrollRepeats([bar({}), bar({ endRepeat: true }), bar({})])).toEqual([0, 1, 0, 1, 2]);
    expect(unrollRepeats([bar({}), bar({}), bar({})])).toEqual([0, 1, 2]);
  });

  it('unrolls first and second endings', () => {
    const bars = [
      bar({ startRepeat: true }),
      bar({ endings: [1], endRepeat: true }),
      bar({ endings: [2] }),
      bar({}),
    ];
    expect(unrollRepeats(bars)).toEqual([0, 1, 0, 2, 3]);
  });

  it('unrolls two sections back to back and a three-time ending', () => {
    const two = [
      bar({ startRepeat: true, endRepeat: true }),
      bar({ startRepeat: true, endRepeat: true }),
    ];
    expect(unrollRepeats(two)).toEqual([0, 0, 1, 1]);
    const three = [
      bar({ startRepeat: true }),
      bar({ endings: [1, 2], endRepeat: true }),
      bar({ endings: [3] }),
      bar({}),
    ];
    expect(unrollRepeats(three)).toEqual([0, 1, 0, 1, 0, 2, 3]);
  });

  it('agrees with abcjs on real repeat structures', () => {
    expectSameAsAbcjs('X:1\nM:4/4\nL:1/4\nK:C\n|: C D E F | G A B c :| c B A G |]\n');
    expectSameAsAbcjs('X:1\nM:4/4\nL:1/4\nK:C\nC D E F |: G A B c |1 c B A G :|2 c4 |]\n');
    expectSameAsAbcjs('X:1\nM:2/4\nL:1/8\nK:D\nA2 |: d2 fd | e2 ge :|: f2 af | g2 e2 :|\n');
    expectSameAsAbcjs(
      'X:1\nM:6/8\nL:1/8\nK:G\nD |: G2 A B2 c | d3 d2 D :|\n|: g2 f e2 d |1 c3 B2 A :|2 G6 |]\n',
    );
  });

  it('keeps written and played positions apart', () => {
    const s = parseScore('X:1\nM:4/4\nL:1/4\nK:C\n|: C D E F | G A B c :| c4 |]\n');
    expect(s.barCount).toBe(3);
    expect(s.playOrder).toEqual([0, 1, 0, 1, 2]);
    const played = performVoice(s, 0);
    expect(played.length).toBe(17);
    expect(played[8]!.note).toBe(s.melody[0]);
    expect(played[8]!.pass).toBe(2);
    expect(played[8]!.startTick).toBe(8 * Q);
    expect(played[16]!.startTick).toBe(16 * Q);
    expect(performanceTicks(s)).toBe(20 * Q);
    expect(s.totalTicks).toBe(12 * Q);
  });
});

describe('parseScore: two staves, chords and words', () => {
  const abc = `X:1
T:Two hands
M:4/4
L:1/4
Q:1/4=90
K:G
V:1 clef=treble
V:2 clef=bass
[V:1] D | "G" G2 A B | "D7" c3/2 d/2 ^c z | "G" [B2d2g2] G2- | G2 z2 |]
w: A-maz-ing grace how sweet the sound, oh yes
[V:2] z | [G,,B,,D,]4 | [D,^F,A,]4 | G,,4- | G,,2 z2 |]
`;
  const s = parseScore(abc);

  it('reads both voices with their clefs', () => {
    expect(s.voices.length).toBe(2);
    expect(s.voices[0]!.clef).toBe('treble');
    expect(s.voices[1]!.clef).toBe('bass');
    expect(s.voices[1]!.notes[0]!.clef).toBe('bass');
    expect(s.voices[1]!.notes.slice(0, 3).map((n) => n.midi)).toEqual([43, 47, 50]);
    expect(s.voices[1]!.notes[0]!.chordSize).toBe(3);
    expect(s.voices[1]!.notes[0]!.staffStep).toBe(0);
    expect(s.pickupTicks).toBe(Q);
    expect(s.barCount).toBe(4);
  });

  it('takes the top note of a right-hand chord as the melody', () => {
    const chordBar = s.melody.filter((n) => n.bar === 3);
    expect(chordBar[0]!.midi).toBe(79);
    expect(chordBar[0]!.chordSize).toBe(3);
    expect(s.voices[0]!.notes.filter((n) => n.bar === 3 && n.tickInBar === 0).length).toBe(3);
  });

  it('sets the words under the notes', () => {
    expect(s.hasLyrics).toBe(true);
    expect(s.melody.slice(0, 4).map((n) => n.lyric)).toEqual(['A', 'maz', 'ing', 'grace']);
    expect(s.melody[0]!.lyricContinues).toBe(true);
    expect(s.melody[3]!.lyricContinues).toBe(false);
  });

  it('matches abcjs for both hands', () => {
    expectSameAsAbcjs(abc);
  });

  it('reads chord symbols with sharps and slashes', () => {
    const t = parseScore('X:1\nM:4/4\nL:1/4\nK:A\n"A" A2 "E7/G#" B2 | "F#m" c2 "^a note" d2 |]\n');
    expect(t.chordSymbols.map((c) => c.symbol)).toEqual(['A', 'E7/G#', 'F#m']);
    expect(t.chordSymbols[1]!.chord.bass).toBe(8);
    expect(t.chordSymbols[1]!.tickInBar).toBe(2 * Q);
  });
});

describe('parseScore: guitar clef', () => {
  it('sounds an octave lower in the treble-8 clef, as guitar music is written', () => {
    const abc = 'X:1\nM:4/4\nL:1/4\nK:C clef=treble-8\nE A d g |]\n';
    const s = parseScore(abc);
    const theirs = abcjsTracks(abc)[0]!.map((n) => n[0]);
    expect(s.melody.map((n) => n.midi)).toEqual(theirs);
  });
});
