// The tunes that ship with the app. Every one was written for this app, so
// there is nothing here from a book, a recording or memory of another tune.
// They are small on purpose: each exists to exercise one part of the app.
// Your own songs come in through "Add a song" and stay on your device.

export interface BuiltInTune {
  id: string;
  /** What it is for, shown under the title. */
  purpose: string;
  instrument: 'keys' | 'guitar' | 'voice';
  abc: string;
}

export const TUNE_CREDIT = 'Written for Reprise';

export const BUILT_IN_TUNES: BuiltInTune[] = [
  {
    id: 'stepping-stones',
    purpose: 'Three notes, C D E, with the chords C and G. The demo tune.',
    instrument: 'keys',
    abc: `X:1
T:Stepping Stones
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=88
K:C
"C"C D E2 | E D C2 | "G"D E D2 | "C"E2 C2 |
"C"C D E2 | E D C2 | "G"D D E D | "C"C4 |]
`,
  },
  {
    id: 'five-finger-walk',
    purpose: 'Five notes, C to G, sixteen bars with a tie across a bar line.',
    instrument: 'keys',
    abc: `X:1
T:Five Finger Walk
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=96
K:C
"C"E G F E | D2 C2 | "G"D F E D | "C"E4 |
"C"E G F E | D2 C2 | "G"D E F D | "C"C4 |
"G"G2 F2 | "C"E2 D2 | "G"G F E D- | D4 |
"C"E G F E | D2 C2 | "G"D F E D | "C"C4 |]
`,
  },
  {
    id: 'small-waltz',
    purpose: 'Three in a bar, with a pickup note and one sharp in the key.',
    instrument: 'keys',
    abc: `X:1
T:Small Waltz
C:${TUNE_CREDIT}
M:3/4
L:1/4
Q:1/4=108
K:G
D | "G"G2 A | B2 G | "D"A2 F | "G"G2 D | "G"G2 A | B2 d | "D"c B A | "G"G2 |]
`,
  },
  {
    id: 'grey-morning',
    purpose: 'A minor tune, to hear and play the darker scale.',
    instrument: 'keys',
    abc: `X:1
T:Grey Morning
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=80
K:Am
"Am"A, C E2 | D C B,2 | "Dm"D F E D | "E"E4 |
"Am"A, C E2 | D C B,2 | "E"E D C B, | "Am"A,4 |]
`,
  },
  {
    id: 'two-hands',
    purpose: 'A melody over held left-hand notes, on two staves: the first piece for both hands.',
    instrument: 'keys',
    abc: `X:1
T:Two Hands
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=80
K:C
V:1 clef=treble
V:2 clef=bass
[V:1] E G F E | D2 C2 | D F E D | C4 |]
[V:2] C,4 | G,4 | G,4 | C,4 |]
`,
  },
  {
    id: 'morning-round',
    purpose: 'A short song with words, for singing a line with its syllables.',
    instrument: 'voice',
    abc: `X:1
T:Morning Round
C:Words and music written for Reprise
M:4/4
L:1/4
Q:1/4=84
K:C
C D E C | E F G2 | G F E D | C4 |]
w: Morn-ing comes and light re-turns, steps be-gin a-gain.
`,
  },
  {
    id: 'open-strings',
    purpose: 'The six open strings of the guitar, low to high and back.',
    instrument: 'guitar',
    abc: `X:1
T:Open Strings
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=72
K:C clef=treble-8
E,2 A,2 | D2 G2 | B2 e2 | e4 | e2 B2 | G2 D2 | A,2 E,2 | E,4 |]
`,
  },
  {
    id: 'first-position',
    purpose: 'Single notes on the top three guitar strings, frets 0 to 3.',
    instrument: 'guitar',
    abc: `X:1
T:First Position
C:${TUNE_CREDIT}
M:4/4
L:1/4
Q:1/4=76
K:C clef=treble-8
e f g2 | g f e2 | B c d2 | d c B2 | G A B c | d2 B2 | e d c B | G4 |]
`,
  },
];
