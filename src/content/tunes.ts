// The tunes that ship with the app. Every one was written for this app, so
// there is nothing here from a book, a recording or memory of another tune.
// They are small on purpose: each exists to exercise one part of the app.
// Your own songs come in through the search or as files, and stay on your device.

export interface BuiltInTune {
  id: string;
  /** What it is for, shown under the title. */
  purpose: string;
  instrument: 'keys' | 'guitar' | 'voice';
  abc: string;
  /** Who plays along, bar for bar, where the tune is not alone. */
  others?: string;
}

export const TUNE_CREDIT = 'Written for Reprise';

/** The song on whose lines singing is practised as long as the learner has none in hand that has words. */
export const TO_PRACTISE_ON = 'no-reason-to-be-fast';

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
    id: TO_PRACTISE_ON,
    purpose:
      'A slow song with words and a small band: eight lines to say, to sing on one breath, and to sing late on purpose.',
    instrument: 'voice',
    abc: `X:1
T:No Reason to Be Fast
C:Words and music written for Reprise
% reprise-parts [["Voice"]]
% reprise-drums {"kinds":[[0,51,46,20160,44,58,20160,51,40,40320,51,44,60480,44,58,60480,51,40],[0,51,46]],"bars":[null,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1]}
M:4/4
L:1/8
Q:1/4=72
K:C
E | "C"G3 A GE DE | "Am7"C6 z D | "Dm7"F3 G FD CD | "G7"B,6 z G |
w: I walked the long way home to-night to hear the rain come down the street, and
"Em7"B3 c BG EG | "A7"A6 z A | "Dm7"c3 B AG FE | "G7"D6 z G |
w: ev-'ry win-dow had a light, and ev-'ry pud-dle had a beat. The
"Fmaj7"A3 A cc BA | "Fm6"c6 z c | "Em7"B3 G EG BA | "A7"G6 z E |
w: last bus passed, I let it go, I had no rea-son to be fast. The
"Dm7"F3 G Ac BA | "G7"B6 z G | "Dm7"c3 B "G7"AG ED | "C6"C6 z |]
w: slow-est roads are good to know: they make a qui-et eve-ning last.
`,
    others: `X:1
T:No Reason to Be Fast
% reprise-parts [["Piano",0],["Plucked bass",32]]
M:4/4
L:1/8
Q:1/4=72
%%score 1 2
K:C
V:1 clef=bass
V:2 clef=bass
[V:1] z | [E,G,D]4 [E,G,D]4 | [E,G,C]4 [E,G,C]4 | [F,A,C]4 [F,A,C]4 | [F,B,D]4 [F,B,D]4 |
[V:2] z | C,,4 G,,4 | A,,4 E,,4 | D,,4 A,,4 | G,,4 D,,4 |
[V:1] [D,G,B,]4 [D,G,B,]4 | [^C,G,B,]4 [C,G,B,]4 | [C,F,A,]4 [C,F,A,]4 | [B,,F,A,]4 [B,,F,A,]4 |
[V:2] E,,4 B,,,4 | A,,,4 ^C,,4 | D,,4 A,,,4 | G,,4 G,,2 ^F,,2 |
[V:1] [E,A,C]4 [E,A,C]4 | [F,_A,D]4 [F,A,D]4 | [G,B,D]4 [G,B,D]4 | [G,^CE]4 [G,CE]4 |
[V:2] F,,4 C,,4 | F,,4 D,,4 | E,,4 B,,,4 | A,,,4 ^C,,4 |
[V:1] [F,CE]4 [F,CE]4 | [F,B,E]4 [F,B,D]4 | [F,A,C]4 [F,B,D]4 | [E,A,D]7 |]
[V:2] D,,4 F,,4 | G,,4 G,,,4 | D,,4 G,,,4 | C,,7 |]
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
