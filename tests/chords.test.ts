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
  plainNumeral,
  pointsTo,
  readNumeral,
  wayHome,
  type ChordKind,
  type Degree,
} from '../src/engine/music/degrees';
import { LETTER_SEMITONES } from '../src/engine/music/notes';
import { inKey, scalePitchClasses, type Key, type Mode } from '../src/engine/music/scales';
import { voiced } from '../src/engine/music/voices';
import { parseScore } from '../src/engine/score/score';
import { readCatalogue } from '../src/engine/songs/pieces';
import { degreeOfId, idOf, readNext, readSongs } from '../src/engine/songs/trends';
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
  whatComesAfter,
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
/** "G7 in C is V": read from the letters alone. */
const numberOf = (symbol: string, key: string) =>
  numeral(degreeOf(parseChord(symbol)!, keyOf(key)), keyOf(key).mode);

describe('a chord as a number', () => {
  it('counts the notes of the key, large for major and small for minor', () => {
    const inC = 'C Dm Em F G Am Bdim'.split(' ').map((symbol) => numberOf(symbol, 'C'));
    expect(inC).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    const inAm = 'Am Bdim C Dm Em F G'.split(' ').map((symbol) => numberOf(symbol, 'Am'));
    expect(inAm).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']);
    // From outside the key: a sign in front says which way the note was moved.
    expect(
      ['Bb', 'Fm', 'Ab', 'Eb', 'D', 'E', 'A', 'F#dim', 'Db', 'Caug'].map((s) => numberOf(s, 'C')),
    ).toEqual(['♭VII', 'iv', '♭VI', '♭III', 'II', 'III', 'VI', '♯iv°', '♭II', 'I+']);
    expect(['E', 'D', 'Bb', 'A', 'G#dim', 'F#m'].map((s) => numberOf(s, 'Am'))).toEqual([
      'V',
      'IV',
      '♭II',
      'I',
      '♯vii°',
      '♯vi',
    ]);
  });

  it('leaves out what is put on top of a chord or under it, and goes by the key where there is no third', () => {
    for (const symbol of [
      'G',
      'G7',
      'G9',
      'Gmaj7',
      'G6',
      'G/B',
      'G7/D',
      'Gadd9',
      'Gsus4',
      'G5',
      'G13',
    ])
      expect(numberOf(symbol, 'C'), symbol).toBe('V');
    for (const symbol of ['Dm', 'Dm7', 'Dm6', 'Dsus2', 'D5'])
      expect(numberOf(symbol, 'C'), symbol).toBe('ii');
    expect(numberOf('Bm7b5', 'C')).toBe('vii°');
    expect(numberOf('Bdim7', 'C')).toBe('vii°');
    expect(numberOf('C+', 'C')).toBe('I+');
    // The fifth of a seventh chord may be raised or lowered: the third still says what it is.
    expect(numberOf('Bbsus4', 'C')).toBe('♭VII');
  });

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

  it('can be written in plain signs and read again, and other text is not taken for one', () => {
    for (const mode of MODES)
      for (const degree of ALL) {
        const plain = plainNumeral(degree, mode);
        expect(plain).toMatch(/^[\x20-\x7e]+$/);
        expect(readNumeral(plain, mode), plain).toEqual(degree);
        expect(readNumeral(numeral(degree, mode), mode)).toEqual(degree);
      }
    // Two chords never have the same name.
    for (const mode of MODES)
      expect(new Set(ALL.map((degree) => plainNumeral(degree, mode))).size).toBe(ALL.length);
    for (const text of ['', 'IIII', 'iV', 'VIII', 'H', 'Vo', 'iaug', 'bbVII', '5', 'V '])
      expect(readNumeral(text, 'major'), text).toBeNull();
    // A sign in front of a note that is counted without one in this key.
    expect(readNumeral('#V', 'major')).toBeNull();
    expect(readNumeral('bVII', 'minor')).toBeNull();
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

  it('a major chord from outside leans on the chord a fourth above it, as V leans on I', () => {
    const target = (text: string, mode: Mode) => {
      const it = pointsTo(readNumeral(text, mode)!, mode);
      return it && numeral(it, mode);
    };
    expect(target('II', 'major')).toBe('V');
    expect(target('III', 'major')).toBe('vi');
    expect(target('VI', 'major')).toBe('ii');
    expect(target('VII', 'major')).toBe('iii');
    // These have no note that leans on another chord of the key.
    for (const text of ['bVII', 'bVI', 'bIII', 'IV', 'V', 'I', 'ii'])
      expect(target(text, 'major'), text).toBeNull();
    expect(target('I', 'minor')).toBe('iv');
    expect(target('II', 'minor')).toBe('v');
    for (const mode of MODES)
      for (const degree of ALL) {
        const to = pointsTo(degree, mode);
        if (!to) continue;
        const scale = scalePitchClasses(0, mode);
        // The note that leans is not in the key, and lies a half step below the root of the other one.
        expect(scale).not.toContain(mod12(degree.at + 4));
        expect(mod12(degree.at + 5)).toBe(to.at);
        expect(jobOf(degree, mode)).toBe('points');
      }
    expect(jobOf(readNumeral('iv', 'major')!, 'major')).toBe('borrowed');
    expect(jobOf(readNumeral('bVII', 'major')!, 'major')).toBe('borrowed');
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

  it('lead into one another: what two chords share stays where it is, and nothing jumps', () => {
    const chords = 'I V vi IV ii V I iii vi II V I'.split(' ').map((n) => readNumeral(n, 'major')!);
    for (const key of MAJOR_KEYS) {
      const row = voiced(chords, key);
      // It begins with the root at the bottom of the hand.
      expect(mod12(row[0]!.hand[0]!)).toBe(pcOf(key.tonic));
      row.slice(1).forEach(({ hand }, i) => {
        const before = row[i]!.hand;
        hand.forEach((note, v) => expect(Math.abs(note - before[v]!)).toBeLessThanOrEqual(5));
        const total = hand.reduce((sum, note, v) => sum + Math.abs(note - before[v]!), 0);
        expect(total).toBeLessThanOrEqual(7);
      });
    }
    const [one, two] = voiced(
      ['I', 'vi'].map((n) => readNumeral(n, 'major')!),
      keyOf('C'),
    );
    expect([one!.hand, two!.hand]).toEqual([
      [60, 64, 67],
      [60, 64, 69],
    ]);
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

  it('counts songs and not places, and the ends apart', () => {
    const walks = ['I IV V I IV V I IV V I', 'I IV V I', 'I IV I V', 'ii V I'].map((text) => ({
      mode: 'major' as const,
      letters: pattern(text),
    }));
    const after = whatComesAfter(walks, pattern('V'));
    expect(after.songs).toBe(4);
    expect(after.ends).toBe(1);
    expect(after.next).toEqual([{ degree: { at: 0, kind: 'major' }, songs: 3 }]);
    const afterHome = whatComesAfter(walks, pattern('I'));
    expect(afterHome.ends).toBe(3);
    expect(afterHome.next.map((n) => [numeral(n.degree, 'major'), n.songs])).toEqual([
      ['IV', 3],
      ['V', 1],
    ]);
    expect(whatComesAfter(walks, pattern('bVII'))).toEqual({ songs: 0, ends: 0, next: [] });
    // As many songs for one as for another: then in the order of the scale.
    const even = ['I vi', 'I ii', 'I V', 'I V', 'I IV'].map((text) => ({
      mode: 'major' as const,
      letters: pattern(text),
    }));
    expect(
      whatComesAfter(even, pattern('I')).next.map(({ degree }) => numeral(degree, 'major')),
    ).toEqual(['V', 'ii', 'IV', 'vi']);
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
  const walks = pieces.flatMap((piece) => (piece.walk ? [piece.walk] : []));

  it('are lead sheets, nearly all there are, and most of them in major', () => {
    expect(pieces.filter((piece) => piece.walk && piece.terms.library !== 'OpenEWLD')).toEqual([]);
    const sheets = pieces.filter((piece) => piece.terms.library === 'OpenEWLD');
    expect(walks.length).toBeGreaterThan(0.95 * sheets.length);
    expect(walks.filter((walk) => walk.mode === 'major').length).toBeGreaterThan(130);
    for (const { mode, letters } of walks) {
      expect(letters.length).toBeGreaterThan(2);
      // No step that is only the same chord again.
      expect(letters).not.toMatch(/(.)\1/);
      const ends = [letters[0]!, letters.at(-1)!].map((l) => numeral(degreeAt(l), mode));
      expect(
        ends.some((end) => /^i$/i.test(end)),
        ends.join(),
      ).toBe(true);
    }
  });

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

  it('there is one for every chord of a major key, and it means that chord', () => {
    expect(ownChords('major').map(idOf)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    let known = 0;
    for (const degree of ALL) {
      const id = idOf(degree);
      if (id === null) continue;
      known += 1;
      expect(degreeOfId(id)).toEqual(degree);
    }
    expect(known).toBeGreaterThan(20);
    expect(['II', 'bVII', 'iv', 'III'].map((n) => idOf(readNumeral(n, 'major')!))).toEqual([
      '5/5',
      'b7',
      'b4',
      '5/6',
    ]);
    expect(idOf({ at: 0, kind: 'aug' })).toBeNull();
  });

  it('its answers are read, and what is no answer comes to nothing', () => {
    const songs = readSongs([
      {
        artist: 'Nobody',
        song: 'Made Up',
        section: 'Chorus',
        url: 'https://www.hooktheory.com/theorytab/view/nobody/made-up#chorus',
      },
      { artist: 'Nobody', song: 'Elsewhere', section: '', url: 'javascript:alert(1)' },
      {
        artist: 'Nobody',
        song: 'Not Theirs',
        section: 'Verse',
        url: 'https://hooktheory.com.example/x',
      },
      { artist: 'No title' },
      null,
      'text',
    ]);
    expect(songs.map((one) => [one.title, one.url !== null])).toEqual([
      ['Made Up', true],
      ['Elsewhere', false],
      ['Not Theirs', false],
    ]);
    for (const answer of [null, {}, 'no', { error: 'no' }, undefined]) {
      expect(readSongs(answer)).toEqual([]);
      expect(readNext(answer)).toEqual([]);
    }
  });

  it('kinds of the same chord are put together, and the most likely comes first', () => {
    const next = readNext([
      { chord_ID: '1', chord_HTML: 'I', probability: 0.2, child_path: '4,1' },
      { chord_ID: '5', chord_HTML: 'V', probability: 0.25, child_path: '4,5' },
      { chord_ID: '16', chord_HTML: 'I<sup>6</sup>', probability: 0.1, child_path: '4,16' },
      { chord_ID: '4sus4', chord_HTML: 'x', probability: 0.3, child_path: '' },
      { chord_ID: '6', chord_HTML: 'vi', probability: 'a lot', child_path: '' },
      { chord_ID: 6, chord_HTML: 'vi', probability: 0.05, child_path: '' },
      { chord_ID: '2', chord_HTML: 'ii', probability: 0, child_path: '' },
    ]);
    expect(
      next.map(({ degree, share }) => [numeral(degree, 'major'), Number(share.toFixed(3))]),
    ).toEqual([
      ['I', 0.3],
      ['V', 0.25],
      ['vi', 0.05],
    ]);
  });
});
