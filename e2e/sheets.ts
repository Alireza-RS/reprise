// Chord sheets for the tests, and answers of the library of words. All words are
// made up. They mean nothing.

import type { Page } from '@playwright/test';

/** Under one line there is a sign that nobody can read, the capo is on, and the speed is said. */
export const TEXT = `Made Up River Chords by Nobody At All
Tempo: 120 bpm
Capo: 2nd fret

[Intro]
G  D  Em  C

[Verse 1]
G            D
Lo the mandle, ro the river
Em              C
ka lo mi the ten and so
G            D
vi the mandle, no the river
C         G7x   G
del the fer and so

[Chorus]
C      D       G      Em
Sha la mi, sha la mi, sha la
C      D       Em     G
Sha la mi, and so the river

[Verse 2]
G            D
Lo the mandle, pi the river
Em              C
ka lo mi the glu and so`;
/** Without a word about its speed or a capo. */
export const BARE = TEXT.replace(/^Tempo.*\nCapo.*\n/m, '').replace('G7x', '   ');

/** Its lines, as they are when each chord lasts one bar. */
export const LINES = [
  'G D Em C',
  'G D',
  'Em C',
  'G D',
  'C G',
  'C D G Em',
  'C D Em G',
  'G D',
  'Em C',
];

/** The chords of each line as they stand on the page, bar by bar: "G | D C". */
export const lines = (page: Page) =>
  page
    .getByTestId('landscape')
    .locator('.chart-line')
    .evaluateAll((all) =>
      all.map((line) =>
        [...line.querySelectorAll('.chart-bar')]
          .map((bar) =>
            bar
              .getAttribute('aria-label')!
              .replace(/^Bar \d+: /, '')
              .split('; then ')
              .map((one) => one.split(', ')[0])
              .join(' '),
          )
          .join(' | '),
      ),
    );
/** The same, where every chord lasts one bar. */
export const barByBar = LINES.map((line) => line.split(' ').join(' | '));

export const stamp = (seconds: number) =>
  `[${String(Math.floor(seconds / 60)).padStart(2, '0')}:${(seconds % 60).toFixed(2).padStart(5, '0')}]`;
export const answerOf = (id: number, duration: number, timed: string | null) => ({
  id,
  ...{ trackName: 'A Name', artistName: 'Somebody', albumName: 'A Record', duration },
  ...{ plainLyrics: 'La la la\nand so on', syncedLyrics: timed },
});
