import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  find,
  isNear,
  KINDS,
  kindsOf,
  readCatalogue,
  searched,
  searchedPiece,
  wordsOf,
} from '../src/engine/songs/pieces';

// The list of free pieces that travels with the app, and the search over it.
// The rules are tried on a few made-up lines first, then on the list itself.

const MADE_UP = [
  '@leadsheets aaa111',
  'After the Rain	Ann Example	Ann_Example/After_the_Rain',
  '@lieder bbb222',
  'Der Bach (2)	Otto Beispiel	Beispiel,_Otto/3_Lieder,_Op.7/2_Der_Bach	lc123.mxl	3 Lieder, Op.7	2	Ida Muster',
  'Ohne Titel	Otto Beispiel	Beispiel,_Otto/_/Ohne\u00a0Titel?\tlc9.mscx',
  '@mutopia ccc333',
  'Sonatine: Allegro	A. N. Other	OtherAN/O1/one	12	0	Op. 1	Piano	Some Typist	1.5',
  'Suite	A. N. Other	OtherAN/suite	13	sa4.0		Voice, Violin and Piano		zip',
  'Air	Traditional	Trad/air#1	14	by3.0		Guitar		',
  '',
].join('\n');

describe('the list of free pieces', () => {
  const pieces = readCatalogue(MADE_UP);
  const named = (title: string) => pieces.find((piece) => piece.title === title)!;

  it('knows of each piece who wrote it, what it is for, and on what terms it is free', () => {
    expect(pieces.map(({ title, by, detail }) => [title, by, detail])).toEqual([
      ['After the Rain', 'Ann Example', 'Tune and chords'],
      ['Der Bach (2)', 'Otto Beispiel', 'no. 2 of 3 Lieder, Op.7. Voice and piano'],
      ['Ohne Titel', 'Otto Beispiel', 'Voice and piano'],
      ['Sonatine: Allegro', 'A. N. Other', 'Op. 1. Piano'],
      ['Suite', 'A. N. Other', 'Voice, Violin and Piano'],
      ['Air', 'Traditional', 'Guitar'],
    ]);
    expect(pieces.map(({ terms }) => terms.library)).toEqual([
      'OpenEWLD',
      'OpenScore Lieder',
      'OpenScore Lieder',
      'Mutopia',
      'Mutopia',
      'Mutopia',
    ]);
    expect(named('Sonatine: Allegro').terms).toMatchObject({
      licence: 'free for any use (CC0)',
      credit: 'Some Typist',
      url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=12',
    });
    expect(named('Suite').terms.licence).toMatch(
      /passed on under the same terms \(CC BY-SA 4\.0\)/,
    );
    expect(named('Air').terms.licence).toMatch(/source named \(CC BY 3\.0\)/);
    expect(named('Air').terms).not.toHaveProperty('credit');
  });

  it('says who plays in each piece, in the words of its library', () => {
    expect(pieces.map(({ forWhat }) => forWhat)).toEqual([
      'Tune and chords',
      'Voice and piano',
      'Voice and piano',
      'Piano',
      'Voice, Violin and Piano',
      'Guitar',
    ]);
  });

  it('gives the address of each file, whatever signs its name has', () => {
    const raw = 'https://raw.githubusercontent.com';
    expect(named('After the Rain').sites).toEqual([
      [`${raw}/00sapo/OpenEWLD/aaa111/dataset/Ann_Example/After_the_Rain/After_the_Rain.mxl`],
    ]);
    expect(named('Der Bach (2)').sites).toEqual([
      [
        `${raw}/OpenScore/Lieder/bbb222/scores/Beispiel%2C_Otto/3_Lieder%2C_Op.7/2_Der_Bach/lc123.mxl`,
      ],
    ]);
    // (The second blank is one that does not break a line, and has to stay one.)
    expect(named('Ohne Titel').sites[0]![0]).toMatch(/\/_\/Ohne%C2%A0Titel%3F\/lc9\.mscx$/);
  });

  it('names a second and a third site that keep the same files, and where several movements lie', () => {
    const [own, ...copies] = named('Sonatine: Allegro').sites;
    expect(own).toEqual([
      'https://www.mutopiaproject.org/ftp/OtherAN/O1/one/one.mid',
      'https://www.mutopiaproject.org/ftp/OtherAN/O1/one/one-mids.zip',
    ]);
    expect(copies).toHaveLength(2);
    for (const site of copies)
      expect(site.map((url) => url.split('/').at(-1))).toEqual(['one.mid', 'one-mids.zip']);
    expect(named('Sonatine: Allegro').pickup).toBe(1.5);
    // Of these it is known that there is a zip.
    expect(named('Suite').sites[0]![0]).toMatch(/suite-mids\.zip$/);
    expect(named('Suite')).not.toHaveProperty('pickup');
    expect(named('Air').sites[0]![0]).toMatch(/air%231\/air%231\.mid$/);
  });

  it('puts what can be played on keys before what cannot', () => {
    const worth = Object.fromEntries(pieces.map((piece) => [piece.title, piece.worth]));
    expect(worth['Sonatine: Allegro']).toBeGreaterThan(worth['Suite']!);
    expect(worth['Suite']).toBeGreaterThan(worth['Air']!);
  });
});

describe('looking for a piece', () => {
  const one = (title: string, by = '', others = '', worth = 0) =>
    searched({ title, by }, others, worth);
  const shelf = [
    one('Suite Bergamasque: Clair de Lune', 'C. Debussy', 'Piano', 3),
    one('Clair de lune', 'Gabriel Fauré', 'Voice and piano', 2),
    one('Au Clair de la Lune', 'F. Horetzky', 'Guitar', 1),
    one('Für Elise', 'L. V. Beethoven', 'Piano', 3),
    one('Sonata No. 14, ‘Moonlight’', 'L. V. Beethoven', 'Piano', 3),
    one('Rondo alla Turca', 'W. A. Mozart', 'Piano', 3),
    one('Menuett', 'J. S. Bach', 'Harpsichord', 3),
    one('L’ombre des arbres', 'C. Debussy', 'Voice and piano. Paul Verlaine', 2),
    one('Air on a String', 'J. S. Bach', 'Violin', 0),
    one('Spring', 'A. Vivaldi', 'Violin', 0),
    one('Le Printemps', 'A. Vivaldi', 'Violin', 0),
    one('A Song of the Sea', 'Nobody', '', 0),
  ];
  const titles = (words: string) => find(shelf, words).items.map((item) => item.title);

  it('finds the title of a part as well as that of the whole', () => {
    expect(titles('clair de lune').slice(0, 2)).toEqual([
      'Suite Bergamasque: Clair de Lune',
      'Clair de lune',
    ]);
    expect(titles('claude debussy clair de lune')).toEqual(['Suite Bergamasque: Clair de Lune']);
    expect(titles('faure clair')).toEqual(['Clair de lune']);
  });

  it('does not mind accents, capital letters, apostrophes and how two dots are written', () => {
    for (const typed of ['fur elise', 'Für Elise', 'FUER ELISE', 'elise'])
      expect(titles(typed)[0]).toBe('Für Elise');
    expect(titles("l'ombre des arbres")).toEqual(['L’ombre des arbres']);
    expect(titles('lombre')).toEqual(['L’ombre des arbres']);
    expect(titles('moonlight')).toEqual(['Sonata No. 14, ‘Moonlight’']);
  });

  it('finds a word that is not finished yet, and one with a wrong letter', () => {
    expect(titles('moonl')).toEqual(['Sonata No. 14, ‘Moonlight’']);
    expect(titles('monlight sonata')).toEqual(['Sonata No. 14, ‘Moonlight’']);
    expect(titles('beethovn elise')).toEqual(['Für Elise']);
    // A letter is only taken for a wrong one where nothing has the word as it is.
    expect(titles('vivaldi spring')).toEqual(['Spring']);
    expect(titles('sprinq')).toContain('Spring');
  });

  it('knows other names of a piece, and of a kind of piece', () => {
    expect(titles('turkish march')).toEqual(['Rondo alla Turca']);
    expect(titles('minuet')).toEqual(['Menuett']);
    expect(titles('bach minuet')).toEqual(['Menuett']);
  });

  it('looks into what else is known of it', () => {
    expect(titles('verlaine')).toEqual(['L’ombre des arbres']);
    expect(titles('voice piano debussy')).toEqual(['L’ombre des arbres']);
  });

  it('gives what comes nearest when nothing has all of the words, and says that it does', () => {
    expect(find(shelf, 'moonlight')).toMatchObject({ isWhole: true });
    const near = find(shelf, 'moonlight foxtrot');
    expect(near.isWhole).toBe(false);
    expect(near.items.map((item) => item.title)).toEqual(['Sonata No. 14, ‘Moonlight’']);
    expect(find(shelf, 'house of the rising sun').items).toEqual([]);
    expect(find(shelf, 'xylophone').items).toEqual([]);
  });

  it('does not find everything that has "the" in it, unless nothing else is asked for', () => {
    expect(titles('the spring')).toEqual(['Spring']);
    expect(titles('a')).toContain('A Song of the Sea');
    expect(find(shelf, '').items).toEqual([]);
    expect(find(shelf, ' ?! ').items).toEqual([]);
  });

  it('takes two words for near when one letter is missing, extra, wrong, or has changed places', () => {
    for (const [a, b] of [
      ['elise', 'elisa'],
      ['elise', 'elie'],
      ['elise', 'elises'],
      ['elise', 'eilse'],
      ['a', ''],
    ] as const)
      expect([isNear(a, b), isNear(b, a)], `${a} ${b}`).toEqual([true, true]);
    for (const [a, b] of [
      ['elise', 'elsa'],
      ['elise', 'elisabet'],
      ['spring', 'strong'],
      ['abcd', 'badc'],
    ] as const)
      expect([isNear(a, b), isNear(b, a)], `${a} ${b}`).toEqual([false, false]);
  });

  it('takes a text apart into plain words', () => {
    expect(wordsOf('L’Été, Op.12 (nº 3): Straße')).toEqual([
      'lete',
      'op',
      '12',
      'no',
      '3',
      'strasse',
    ]);
    expect(wordsOf('Чайковский')).toEqual(['чаиковскии']);
  });
});

describe('who plays in a piece', () => {
  const kinds = (forWhat: string) => kindsOf({ forWhat });

  it('is every family that takes part', () => {
    expect(kinds('Voice, Violin and Piano')).toEqual(['voice', 'strings']);
    expect(kinds('Flute and Harp')).toEqual(['winds', 'guitar']);
    expect(kinds('2 Violins, Viola, Cello')).toEqual(['strings']);
    expect(kinds('Orchestra: Flutes, Oboes, Horns, Strings')).toEqual([
      'orchestra',
      'strings',
      'winds',
    ]);
    expect(kinds('Choir (SATB)')).toEqual(['voice']);
    expect(kinds('Guitar')).toEqual(['guitar']);
    expect(kinds('Tune and chords')).toEqual(['voice']);
  });

  it('counts a keyboard only where it plays alone', () => {
    expect(kinds('Piano')).toEqual(['keys']);
    expect(kinds('Harpsichord, Piano')).toEqual(['keys']);
    expect(kinds('Organ')).toEqual(['keys']);
    expect(kinds('Violin and Piano')).toEqual(['strings']);
    expect(kinds('Voice and piano')).toEqual(['voice']);
  });

  it('does not take an instrument for a singer, nor a harpsichord for a harp', () => {
    expect(kinds('Tenor Saxophone and Piano')).toEqual(['winds']);
    expect(kinds('Baritone Horn')).toEqual(['winds']);
    expect(kinds('Soprano Recorder')).toEqual(['winds']);
    expect(kinds('Harpsichord')).toEqual(['keys']);
    expect(kinds('Viola da Gamba')).toEqual(['strings']);
    expect(kinds('Flute')).toEqual(['winds']);
    expect(kinds('Lute')).toEqual(['guitar']);
    expect(kinds('Pipe Organ')).toEqual(['keys']);
  });

  it('has no kind where the library does not say, and a name for every kind', () => {
    expect(kinds('')).toEqual([]);
    expect(kinds('Carillon')).toEqual([]);
    expect(new Set(KINDS.map(({ kind }) => kind)).size).toBe(6);
    expect(KINDS.every(({ called }) => called.length > 3)).toBe(true);
  });
});

describe('the list that is in the app', () => {
  const text = readFileSync(new URL('../src/content/catalogue.txt', import.meta.url), 'utf8');
  const pieces = readCatalogue(text);
  const ready = pieces.map(searchedPiece);
  const per = (library: string) => pieces.filter((piece) => piece.terms.library === library);

  it('has the pieces of three libraries, each with a name, an address, and terms to use it on', () => {
    expect([per('OpenEWLD').length, per('OpenScore Lieder').length, per('Mutopia').length]).toEqual(
      [161, 1462, 1993],
    );
    const odd = pieces.filter(
      ({ title, terms, sites, pickup }) =>
        !title.trim() ||
        title !== title.trim() ||
        !/^free/.test(terms.licence) ||
        !/^https:\/\/(github\.com|musescore\.com|www\.mutopiaproject\.org)\/\S+$/.test(
          terms.url!,
        ) ||
        sites
          .flat()
          .some((url) => !/^https:\/\/[a-z.]+\/[^\s?#]+\.(mxl|mscx|mid|zip)$/.test(url)) ||
        sites.flat().some((url) => url.includes('..') || url.includes('undefined')) ||
        !(pickup === undefined || (pickup >= 0 && pickup < 8)),
    );
    expect(odd).toEqual([]);
    // Every file is there once.
    expect(new Set(pieces.map((piece) => piece.sites[0]![0])).size).toBe(pieces.length);
  });

  it('holds nothing that is not on its way to the learner: no line is without its library, no sign unknown', () => {
    const lines = text.split('\n').filter((line) => line && !line.startsWith('@'));
    expect(lines).toHaveLength(pieces.length);
    const licences = new Set(per('Mutopia').map((piece) => piece.terms.licence));
    for (const licence of licences) expect(licence).toMatch(/public domain|CC0|CC BY(-SA)? \d\.\d/);
    // Terms that forbid some uses are not free, whoever asks.
    expect(text).not.toMatch(/\t(nc|nd|by-nc)/i);
  });

  it('puts first what people mean by a well-known name', () => {
    for (const [words, title, by] of [
      ['clair de lune', /Clair de Lune/i, /Debussy/],
      ['fuer elise', /Für Elise/, /Beethoven/],
      ['moonlight sonata', /Moonlight/, /Beethoven/],
      ['the entertainer', /Entertainer/, /Joplin/],
      ['turkish march', /turca/i, /Mozart/],
      ['gymnopedie', /Gymnop/i, /Satie/],
      ['ode to joy', /joy/i, /Beethoven/],
      ['schubert erlkönig', /Erlk/, /Schubert/],
      ['greensleeves', /Greensleeves/i, /./],
      ['scarborough fair', /Scarborough/i, /./],
    ] as const) {
      const first = find(ready, words).items[0];
      expect(first?.title, words).toMatch(title);
      expect(first?.by, words).toMatch(by);
    }
    expect(find(ready, 'house of the rising sun').items).toEqual([]);
  });

  it('is looked through between two letters typed', () => {
    const begun = performance.now();
    for (const words of ['c', 'cl', 'clair de lune', 'beethoven piano', 'zzzz qqqq'])
      find(ready, words);
    // (It takes about a hundredth of a second for each. This is for a slow machine.)
    expect((performance.now() - begun) / 5).toBeLessThan(150);
  });
});
