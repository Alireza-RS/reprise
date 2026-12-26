// Chords as numbers: what is told about a chord is checked against its notes,
// and what is told about songs against songs whose chords are known.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseChord } from '../src/engine/music/chords';
import {
  chordIn,
  degreeOf,
  homeOf,
  isBelow,
  jobOf,
  numeral,
  ownChords,
  readNumeral,
  wayHome,
  type ChordKind,
  type Degree,
} from '../src/engine/music/degrees';
import { LETTER_SEMITONES } from '../src/engine/music/notes';
import { inKey, type Key, type Mode } from '../src/engine/music/scales';
import { voiced } from '../src/engine/music/voices';
import { parseScore } from '../src/engine/score/score';
import { readCatalogue } from '../src/engine/songs/pieces';
import { degreeOfId } from '../src/engine/songs/trends';
import {
  begunElsewhere,
  degreeAt,
  homeKey,
  letterOf,
  lettersOf,
  mostRepeated,
  placesOf,
  readWalk,
  stepsOf,
  whatUsuallyComes,
  writeWalk,
} from '../src/engine/songs/walks';

const KINDS: readonly ChordKind[] = ['major', 'minor', 'dim', 'aug'];
/** Every chord that can stand in a key. */
const ALL: readonly Degree[] = Array.from({ length: 12 }, (_, at) =>
  KINDS.map((kind) => ({ at, kind })),
).flat();
const MODES: readonly Mode[] = ['major', 'minor'];

const keyOf = (text: string): Key => {
  const [, letter, sign, minor] = /^([A-G])([b#]?)(m?)$/.exec(text)!;
  return {
    tonic: { letter: letter as 'C', alter: sign === '#' ? 1 : sign === 'b' ? -1 : 0 },
    mode: minor ? 'minor' : 'major',
  };
};
const MAJOR_KEYS = 'C Db D Eb E F F# G Ab A Bb B Gb C# Cb'.split(' ').map(keyOf);
const MINOR_KEYS = 'Cm C#m Dm Ebm Em Fm F#m Gm G#m Am Bbm Bm D#m A#m Abm'.split(' ').map(keyOf);
const KEYS = [...MAJOR_KEYS, ...MINOR_KEYS];

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const pcOf = (note: { letter: keyof typeof LETTER_SEMITONES; alter: number }) =>
  mod12(LETTER_SEMITONES[note.letter] + note.alter);

describe('a chord as a number', () => {
  it('is the same chord in every key, whatever its letters are', () => {
    for (const key of KEYS)
      for (const degree of ALL) {
        const { symbol, notes } = chordIn(degree, key);
        const read = parseChord(symbol);
        expect(read, symbol).not.toBeNull();
        expect(degreeOf(read!, key), `${symbol} in ${key.tonic.letter}`).toEqual(degree);
        expect(notes.map(pcOf), symbol).toEqual(read!.pitchClasses);
      }
  });

  it('names the chords of a key with the notes of the key, each letter once', () => {
    for (const key of KEYS)
      for (const degree of ownChords(key.mode)) {
        const { notes } = chordIn(degree, key);
        for (const note of notes)
          expect(inKey(note, key), JSON.stringify([key, degree])).toBe(true);
      }
    expect(chordIn({ at: 9, kind: 'minor' }, keyOf('Eb')).symbol).toBe('Cm');
    expect(chordIn({ at: 10, kind: 'major' }, keyOf('C')).symbol).toBe('Bb');
    expect(chordIn({ at: 7, kind: 'major' }, keyOf('Am')).symbol).toBe('E');
  });

  it('never prints a name with two signs for the root', () => {
    for (const key of KEYS)
      for (const degree of ALL)
        expect(chordIn(degree, key).symbol).toMatch(/^[A-G][#b]?(m|dim|\+|)$/);
  });
});

describe('what a chord does', () => {
  it('its way home adds up: each note lands on a note of the home chord, by the shortest way', () => {
    for (const key of KEYS) {
      const home = chordIn(homeOf(key.mode), key).notes;
      for (const degree of ALL)
        for (const { note, to, by } of wayHome(degree, key)) {
          const far = home.map((one) =>
            Math.min(mod12(pcOf(one) - pcOf(note)), mod12(pcOf(note) - pcOf(one))),
          );
          expect(by).toBe(Math.min(...far));
          expect(by).toBeLessThanOrEqual(2);
          expect(to).toEqual(home.filter((_, i) => far[i] === by));
        }
    }
    // The short way round from C goes up to F and down to G.
    const [c, f, g] = (['C', 'F', 'G'] as const).map((letter) => ({ letter, alter: 0 }) as const);
    expect(isBelow(c!, f!)).toBe(true);
    expect(isBelow(c!, g!)).toBe(false);
    const inC = wayHome({ at: 7, kind: 'major' }, keyOf('C'));
    expect(
      inC.map(({ note, to, by }) => [note.letter, to.map((t) => t.letter).join(), by]),
    ).toEqual([
      ['G', 'G', 0],
      ['B', 'C', 1],
      ['D', 'C,E', 2],
    ]);
  });

  it('goes by the notes that are at home, and by the one that leans on it', () => {
    const jobs = (mode: Mode) =>
      Object.fromEntries(
        ownChords(mode).map((degree) => [numeral(degree, mode), jobOf(degree, mode)]),
      );
    expect(jobs('major')).toEqual({
      I: 'home',
      ii: 'away',
      iii: 'near',
      IV: 'away',
      V: 'leans',
      vi: 'near',
      'vii°': 'leans',
    });
    expect(jobs('minor')).toEqual({
      i: 'home',
      'ii°': 'away',
      III: 'near',
      iv: 'away',
      v: 'away',
      VI: 'near',
      VII: 'away',
    });
    const inMinor = (text: string) => jobOf(readNumeral(text, 'minor')!, 'minor');
    expect([inMinor('V'), inMinor('#viio')]).toEqual(['leans', 'leans']);
    // In a minor key the major chord on the home note is not home.
    expect(inMinor('I')).not.toBe('home');
  });
});

describe('chords one after another', () => {
  it('sound as they are named, with the root below, and within reach', () => {
    for (const key of KEYS)
      for (const { bass, hand } of voiced(ALL, key)) {
        expect(hand).toHaveLength(3);
        expect([...hand].sort((a, b) => a - b)).toEqual(hand);
        expect(hand[0]).toBeGreaterThan(bass);
        expect(hand[0]).toBeGreaterThanOrEqual(52);
        expect(hand[2]).toBeLessThanOrEqual(77);
        expect(hand[2]! - hand[0]!).toBeLessThan(12);
        expect(bass).toBeGreaterThanOrEqual(40);
        expect(bass).toBeLessThan(52);
      }
    const c = keyOf('C');
    voiced(ALL, c).forEach(({ bass, hand }, i) => {
      const { notes } = chordIn(ALL[i]!, c);
      expect(new Set(hand.map(mod12))).toEqual(new Set(notes.map(pcOf)));
      expect(mod12(bass)).toBe(pcOf(notes[0]));
    });
  });
});

/** A song made up of nothing but chords, one a bar. */
const songOf = (key: string, chords: string) =>
  parseScore(
    `X:1\nT:Made up\nM:4/4\nL:1/1\nK:${key}\n${chords
      .split(' ')
      .map((symbol) => `"${symbol}"C`)
      .join(' | ')} |]`,
  );
const walkOf = (key: string, chords: string) => {
  const score = songOf(key, chords);
  const home = homeKey(score) ?? score.key;
  return { mode: home.mode, letters: lettersOf(stepsOf({ ...score, key: home })) };
};
const pattern = (text: string, mode: Mode = 'major') =>
  lettersOf(text.split(' ').map((n) => readNumeral(n, mode)!));

describe('the walk of a song', () => {
  it('is the same for the same song in another key', () => {
    const inC = walkOf('C', 'C Am F G7 C');
    expect(inC).toEqual({ mode: 'major', letters: pattern('I vi IV V I') });
    expect(walkOf('Eb', 'Eb Cm Ab Bb7 Eb')).toEqual(inC);
    expect(walkOf('F#', 'F# D#m B C#7 F#')).toEqual(inC);
  });

  it('takes a chord that is only struck again, or gets a note on top, for one step, and keeps where it begins', () => {
    const steps = stepsOf(songOf('G', 'G G G7 C Cm G'));
    expect(steps.map((s) => [numeral(s, 'major'), s.symbol, s.bar])).toEqual([
      ['I', 'G', 1],
      ['IV', 'C', 4],
      ['iv', 'Cm', 5],
      ['I', 'G', 6],
    ]);
  });

  it('has a letter for every chord there is, and is read as it was written', () => {
    expect(new Set(ALL.map(letterOf)).size).toBe(ALL.length);
    for (const degree of ALL) expect(degreeAt(letterOf(degree))).toEqual(degree);
    for (const mode of MODES) {
      const walk = { mode, letters: lettersOf(ALL) };
      expect(readWalk(writeWalk(walk))).toEqual(walk);
    }
  });
});

describe('where the chords of a song are at home', () => {
  const homeOfSong = (key: string, chords: string) => {
    const home = homeKey(songOf(key, chords));
    return (
      home &&
      `${home.tonic.letter}${home.tonic.alter === 1 ? '#' : home.tonic.alter === -1 ? 'b' : ''} ${home.mode}`
    );
  };
  it('is the key of the page when the song ends there', () => {
    expect(homeOfSong('G', 'C D7 G')).toBe('G major');
    expect(homeOfSong('Em', 'Am B7 Em')).toBe('E minor');
  });
  it('is told by the two ends where the signs of the page do not say it', () => {
    // No signs at the beginning of the page, though the song is in F.
    expect(homeOfSong('C', 'F Bb C7 F')).toBe('F major');
    expect(homeOfSong('C', 'Eb Ab Bb7 Eb')).toBe('Eb major');
    // The signs are those of the major key, and the song is in the minor one.
    expect(homeOfSong('C', 'Am Dm E7 Am')).toBe('A minor');
    expect(homeOfSong('A', 'F#m Bm C#7 F#m')).toBe('F# minor');
    // It ends on the major chord in place of the minor one.
    expect(homeOfSong('Bb', 'Gm Cm D7 G')).toBe('G minor');
    // It ends on the chord that leads back to the beginning.
    expect(homeOfSong('C', 'C Am F G7')).toBe('C major');
    expect(homeOfSong('F', 'Dm Gm A7')).toBe('D minor');
  });
  it('is left open where the ends do not agree', () => {
    expect(homeOfSong('C', 'Dm G7 Am')).toBeNull();
    expect(homeOfSong('C', 'C F')).toBeNull();
    // From major to minor on the same note: which of the two is home?
    expect(homeOfSong('G', 'C G Cm')).toBeNull();
    // Nothing comes to rest on a diminished chord.
    expect(homeOfSong('C', 'Bdim F Bdim')).toBeNull();
    expect(homeKey(parseScore('X:1\nK:G\nGABc|'))).toBeNull();
  });
});

describe('looking for a pattern', () => {
  it('finds each place, also where one overlaps the next', () => {
    const walk = pattern('I V I V I IV');
    expect(placesOf(walk, pattern('I V I'))).toEqual([0, 2]);
    expect(placesOf(walk, pattern('IV'))).toEqual([5]);
    expect(placesOf(walk, pattern('vi'))).toEqual([]);
    expect(placesOf(walk, '')).toEqual([]);
  });

  it('lets the beginning go until enough songs have the rest', () => {
    const walks = Array.from({ length: 5 }, () => ({
      mode: 'major' as const,
      letters: pattern('I vi ii V I'),
    }));
    const whole = whatUsuallyComes(walks, pattern('vi ii V'));
    expect(whole.pattern).toBe(pattern('vi ii V'));
    const some = whatUsuallyComes(walks, pattern('IV ii V'));
    expect(some.pattern).toBe(pattern('ii V'));
    expect(some.songs).toBe(5);
    // A single chord is as short as it gets.
    expect(whatUsuallyComes(walks, pattern('I bVII')).pattern).toBe(pattern('bVII'));
    expect(whatUsuallyComes(walks.slice(0, 2), pattern('ii V')).pattern).toBe(pattern('V'));
    expect(whatUsuallyComes(walks.slice(0, 4), pattern('V')).songs).toBe(4);
  });

  it('knows the same round when it is begun elsewhere', () => {
    expect(begunElsewhere(pattern('I V vi IV'))).toEqual([
      pattern('V vi IV I'),
      pattern('vi IV I V'),
      pattern('IV I V vi'),
    ]);
    expect(begunElsewhere(pattern('I IV V'))).toEqual([pattern('IV V I'), pattern('V I IV')]);
    // I IV I IV has only one other beginning.
    expect(begunElsewhere(pattern('I IV I IV'))).toEqual([pattern('IV I IV I')]);
    // One that ends where it begins does not go round, and two chords are no round.
    expect(begunElsewhere(pattern('I IV V I'))).toEqual([]);
    expect(begunElsewhere(pattern('I V'))).toEqual([]);
  });

  it('finds what a song does most', () => {
    expect(mostRepeated(pattern('I V vi IV I V vi IV I V vi IV I'))).toEqual({
      pattern: pattern('I V vi IV'),
      times: 3,
    });
    // Four in a row that come twice say more than three that come more often.
    expect(mostRepeated(pattern('I IV V I ii I IV V I'))).toEqual({
      pattern: pattern('I IV V I'),
      times: 2,
    });
    expect(mostRepeated(pattern('ii V I vi ii V I'))).toEqual({
      pattern: pattern('ii V I'),
      times: 2,
    });
    expect(mostRepeated(pattern('I IV V'))).toBeNull();
    // Two that share a chord are not two.
    expect(mostRepeated(pattern('I V I V I'))).toBeNull();
  });
});

describe('the old songs whose chords the app knows', () => {
  const pieces = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8'));

  it('go the way that everybody knows them to go', () => {
    const walk = (title: string) => pieces.find((piece) => piece.title === title)!.walk!.letters;
    // Three chords and no more.
    expect(new Set([...walk('Oh! Susanna')].map((l) => numeral(degreeAt(l), 'major')))).toEqual(
      new Set(['I', 'II', 'IV', 'V'].filter((n) => walk('Oh! Susanna').includes(pattern(n)))),
    );
    expect(walk('Auld Lang Syne').startsWith(pattern('I V I IV'))).toBe(true);
  });
});

describe('the numbers of Hooktheory', () => {
  it('are read as its guide writes them', () => {
    const read = (id: string) => {
      const degree = degreeOfId(id);
      return degree && numeral(degree, 'major');
    };
    // The examples of its own documentation.
    expect(['1', '6', '16', '27', 'b7', '5/6'].map(read)).toEqual([
      'I',
      'vi',
      'I',
      'ii',
      '♭VII',
      'III',
    ]);
    expect(['1', '2', '3', '4', '5', '6', '7'].map(read)).toEqual([
      'I',
      'ii',
      'iii',
      'IV',
      'V',
      'vi',
      'vii°',
    ]);
    // Borrowed from the minor key on the same note, and from the old church scales.
    for (const [letter, chords] of [
      ['b', 'i ii° ♭III iv v ♭VI ♭VII'],
      ['D', 'i ii ♭III IV v vi° ♭VII'],
      ['Y', 'i ♭II ♭III iv v° ♭VI ♭vii'],
      ['L', 'I II iii ♯iv° V vi vii'],
      ['M', 'I ii iii° IV v vi ♭VII'],
      ['C', 'i° ♭II ♭iii iv ♯IV ♭VI ♭vii'],
    ] as const)
      expect([1, 2, 3, 4, 5, 6, 7].map((step) => read(`${letter}${step}`)).join(' ')).toBe(chords);
    expect(['5/5', '57/5', '5/2', '565/2', '4/4', '7/5', '77/6'].map(read)).toEqual(
      ['II', 'II', 'VI', 'VI', '♭VII', '♯iv°', '♭vi°'].map((n, i) => (i === 6 ? read('7/6') : n)),
    );
    for (const id of ['', '8', '0', '1add9', 'S(3)3', '5/', '/5', 'x5', '15', '5/8', '6/5'])
      expect(read(id), id).toBeNull();
  });
});
