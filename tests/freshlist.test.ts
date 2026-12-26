import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  countsOf,
  factsOf,
  MOST_LETTERS,
  newIn,
  readStamp,
  statesOf,
  whenMade,
  whyNotAList,
  writeStamp,
} from '../src/engine/songs/freshlist';
import { readCatalogue } from '../src/engine/songs/pieces';

// A made-up list of the shape that scripts/libraries.mjs writes. Nothing in it is a real piece.
const STATES = { leadsheets: 'a'.repeat(40), lieder: 'b'.repeat(40), mutopia: 'c'.repeat(40) };
const LINES = [
  '@made 2027-01-05T04:23:00Z',
  `@leadsheets ${STATES.leadsheets}`,
  'A Made-up Song\tSomebody Old\tSomebody_Old/A_Made-up_Song\tMAcIcA',
  'Another One\tSomebody Old\tSomebody_Old/Another_One',
  `@lieder ${STATES.lieder}`,
  'Abendlied\tA. Composer\tComposer,_A/_/Abendlied\tlc1234567.mxl\tSechs Lieder\t3\tA. Poet',
  'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\tlc7654321.mscx',
  `@mutopia ${STATES.mutopia}`,
  'Prelude\tJ. Nobody\tNobodyJ/prelude\t101\t0\tOp. 1\tPiano\tA Typist\t0.5',
  'Suite\tJ. Nobody\tNobodyJ/suite\t102\tsa4.0\t\tGuitar\tA Typist\tzip',
  'Air\tJ. Nobody\tNobodyJ/air\t103\tby4.0\t\tFlute, Piano\tA Typist',
  '@end 7',
];
/** The made-up list with some of its lines changed: each change names a line by how it begins. */
function list(...changes: [begins: string, becomes: string | null][]): string {
  const lines = [...LINES];
  for (const [begins, becomes] of changes) {
    const at = lines.findIndex((line) => line.startsWith(begins));
    if (at < 0) throw new Error(`No line begins with ${begins}`);
    if (becomes === null) lines.splice(at, 1);
    else lines[at] = becomes;
  }
  return `${lines.join('\n')}\n`;
}

describe('a list of free pieces', () => {
  it('is the one that travels with the app', () => {
    const own = readFileSync('src/content/catalogue.txt', 'utf8');
    expect(whyNotAList(own)).toBeNull();
    const facts = factsOf(own);
    expect(facts.pieces).toBe(readCatalogue(own).length);
    expect(facts.pieces).toBeGreaterThan(3000);
    expect(whenMade(facts.made)).toBe(facts.madeAt);
    const counts = countsOf(own);
    expect(counts.leadsheets + counts.lieder + counts.mutopia).toBe(facts.pieces);
    for (const state of Object.values(statesOf(own))) expect(state).toMatch(/^[0-9a-f]{40}$/);
  });

  it('is a made-up one of the same shape, and says of itself when it was made and how much it has', () => {
    expect(whyNotAList(list())).toBeNull();
    expect(factsOf(list())).toEqual({
      made: '2027-01-05T04:23:00Z',
      madeAt: Date.UTC(2027, 0, 5, 4, 23, 0),
      pieces: 7,
    });
    expect(countsOf(list())).toEqual({ leadsheets: 2, lieder: 2, mutopia: 3 });
    expect(statesOf(list())).toEqual(STATES);
    expect(readCatalogue(list())).toHaveLength(7);
  });

  it('may say only the day on which it was made', () => {
    const text = list(['@made', '@made 2026-12-24']);
    expect(whyNotAList(text)).toBeNull();
    expect(factsOf(text).madeAt).toBe(Date.UTC(2026, 11, 24));
  });

  it('must have as many pieces as whoever asks needs', () => {
    expect(whyNotAList(list(), 7)).toBeNull();
    expect(whyNotAList(list(), 8)).toBe('it has lost too many pieces');
  });
});

describe('what is not a list of free pieces', () => {
  const refused: [what: string, text: string, why: string][] = [
    ['nothing', '', 'it does not end where a list ends'],
    [
      'a page of a network that wants a sign-in',
      '<html><body>Sign in</body></html>\n',
      'it does not say when it was made',
    ],
    [
      'a list cut short in the middle of a line',
      list().slice(0, 300),
      'it does not end where a list ends',
    ],
    [
      'a list cut short at the end of a line',
      list().slice(0, list().indexOf('\n@mutopia') + 1),
      'it does not say where it ends',
    ],
    ['a list with an empty line after it', `${list()}\n`, 'it does not end where a list ends'],
    [
      'one that does not say when it was made',
      list(['@made', null]),
      'it does not say when it was made',
    ],
    [
      'one made on a day that no month has',
      list(['@made', '@made 2027-02-30']),
      'it does not say when it was made',
    ],
    [
      'one made at an hour that no day has',
      list(['@made', '@made 2027-01-05T24:00:00Z']),
      'it does not say when it was made',
    ],
    [
      'one made at a time written another way',
      list(['@made', '@made 5 January 2027']),
      'it does not say when it was made',
    ],
    ['one that does not say where it ends', list(['@end', null]), 'it does not say where it ends'],
    [
      'one that says more after its end',
      list(['@end', '@end 7 and more']),
      'it does not say where it ends',
    ],
    [
      'one with fewer pieces than it says',
      list(['Air', null]),
      'it has another number of pieces than it says',
    ],
    [
      'one with more pieces than it says',
      list(['@end', '@end 6']),
      'it has another number of pieces than it says',
    ],
    [
      'one whose libraries are in another order',
      list(
        ['@lieder', `@leadsheets ${STATES.leadsheets}`],
        ['@leadsheets', `@lieder ${STATES.lieder}`],
      ),
      'its libraries are not the three, in their order',
    ],
    [
      'one that lacks a library',
      list(
        ['@mutopia', null],
        ['Prelude', null],
        ['Suite', null],
        ['Air', null],
        ['@end', '@end 4'],
      ),
      'its libraries are not the three, in their order',
    ],
    [
      'one with a library nobody knows',
      list(['@mutopia', `@elsewhere ${STATES.mutopia}`]),
      'its libraries are not the three, in their order',
    ],
    [
      'one with a library that says more than its state',
      list(['@lieder', `@lieder ${STATES.lieder} main`]),
      'its libraries are not the three, in their order',
    ],
    [
      'one with a piece before any library',
      list(['@made', '@made 2027-01-05\nA Song\tSomebody\tSomebody/A_Song']),
      'a piece stands before any library',
    ],
    [
      'one with a library that has nothing',
      list(['Abendlied', null], ['Morgenlied', null], ['@end', '@end 5']),
      'a library is empty',
    ],
    [
      'one whose last library has nothing',
      list(['Prelude', null], ['Suite', null], ['Air', null], ['@end', '@end 4']),
      'a library is empty',
    ],
    [
      'a state that is too short',
      list(['@lieder', `@lieder ${'b'.repeat(39)}`]),
      'a library does not say what state it was in',
    ],
    [
      'a state that is a branch',
      list(['@lieder', '@lieder main']),
      'a library does not say what state it was in',
    ],
    [
      'a state that leads elsewhere',
      list(['@leadsheets', `@leadsheets ../../somebody/else/${'a'.repeat(20)}`]),
      'a library does not say what state it was in',
    ],
    [
      'a state in capitals',
      list(['@mutopia', `@mutopia ${'C'.repeat(40)}`]),
      'a library does not say what state it was in',
    ],
    [
      'a line with too few parts',
      list(['Another One', 'Another One\tSomebody Old']),
      'a line has the wrong number of parts',
    ],
    [
      'a line with too many parts',
      list([
        'A Made-up Song',
        'A Made-up Song\tSomebody Old\tSomebody_Old/A_Made-up_Song\tMAcIcA\tmore',
      ]),
      'a line has the wrong number of parts',
    ],
    [
      'a song with piano that has no file',
      list(['Morgenlied', 'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied']),
      'a line has the wrong number of parts',
    ],
    [
      'a piece with no name',
      list(['Air', '\tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'a piece has no name',
    ],
    [
      'a piece whose name is a space',
      list(['Air', ' \tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'a piece has no name',
    ],
    [
      'a piece in no place',
      list(['Another One', 'Another One\tSomebody Old\t']),
      'a piece is in no place',
    ],
    [
      'a place that leads out of its library',
      list(['Another One', 'Another One\tSomebody Old\t../../../somebody/else/main/x']),
      'a piece is in no place',
    ],
    [
      'a place that leads out further down',
      list(['Prelude', 'Prelude\tJ. Nobody\tNobodyJ/../../x\t101\t0']),
      'a piece is in no place',
    ],
    [
      'a place with a folder called "."',
      list(['Prelude', 'Prelude\tJ. Nobody\tNobodyJ/./x\t101\t0']),
      'a piece is in no place',
    ],
    [
      'a place with a folder that has no name',
      list(['Prelude', 'Prelude\tJ. Nobody\tNobodyJ//x\t101\t0']),
      'a piece is in no place',
    ],
    [
      'a place that begins at the top',
      list(['Prelude', 'Prelude\tJ. Nobody\t/NobodyJ/x\t101\t0']),
      'a piece is in no place',
    ],
    [
      'a place written with the other stroke',
      list(['Prelude', 'Prelude\tJ. Nobody\tNobodyJ\\..\\x\t101\t0']),
      'a piece is in no place',
    ],
    [
      'chords that are not chords',
      list([
        'A Made-up Song',
        'A Made-up Song\tSomebody Old\tSomebody_Old/A_Made-up_Song\tMA/../x',
      ]),
      'chords are not written as chords',
    ],
    [
      'a file that leads elsewhere',
      list(['Morgenlied', 'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\t../../x.mxl']),
      'a song has no file',
    ],
    [
      'a file in a folder of its own',
      list(['Morgenlied', 'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\tx/lc7654321.mscx']),
      'a song has no file',
    ],
    [
      'a file called ".."',
      list(['Morgenlied', 'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\t..']),
      'a song has no file',
    ],
    [
      'a number that is not a number',
      list(['Air', 'Air\tJ. Nobody\tNobodyJ/air\t103&x=1\tby4.0']),
      'the number of a piece is not a number',
    ],
    [
      'a number of seven figures',
      list(['Air', 'Air\tJ. Nobody\tNobodyJ/air\t1234567\tby4.0']),
      'the number of a piece is not a number',
    ],
    [
      'terms that nobody knows',
      list(['Air', 'Air\tJ. Nobody\tNobodyJ/air\t103\tnc4.0']),
      'the terms of a piece are not among the known ones',
    ],
    [
      'terms that are left out',
      list(['Air', 'Air\tJ. Nobody\tNobodyJ/air\t103\t\t\tFlute']),
      'the terms of a piece are not among the known ones',
    ],
    [
      'terms without their number',
      list(['Air', 'Air\tJ. Nobody\tNobodyJ/air\t103\tsa']),
      'the terms of a piece are not among the known ones',
    ],
    [
      'an upbeat that is not a length',
      list(['Prelude', 'Prelude\tJ. Nobody\tNobodyJ/prelude\t101\t0\tOp. 1\tPiano\tA Typist\t1/4']),
      'the upbeat of a piece is not a length',
    ],
    [
      'a sign that writes nothing',
      list(['Air', 'Air\u0000\tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'it has signs that no name needs',
    ],
    [
      'line ends of another kind',
      list().replaceAll('\n', '\r\n'),
      'it has signs that no name needs',
    ],
    [
      'a sign that turns a line round',
      list(['Air', 'Air \u202egnos\tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'it has signs that no name needs',
    ],
    [
      'a sign that cuts a line in two',
      list(['Air', 'Air\u2028@lieder x\tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'it has signs that no name needs',
    ],
    ['a mark before the first letter', `\ufeff${list()}`, 'it has signs that no name needs'],
    [
      'text that could not be read as text',
      list(['Air', 'A\ufffdr\tJ. Nobody\tNobodyJ/air\t103\tby4.0']),
      'it has signs that no name needs',
    ],
    [
      'a line of a thousand and one letters',
      list(['Air', `${'A'.repeat(977)}\tJ. Nobody\tNobodyJ/air\t103\tby4.0`]).replace(
        `${'A'.repeat(977)}`,
        'A'.repeat(1001 - '\tJ. Nobody\tNobodyJ/air\t103\tby4.0'.length),
      ),
      'a line is too long',
    ],
    [
      'more than any list has',
      `${list().slice(0, -1)}${'\n'.padEnd(MOST_LETTERS, ' ')}\n`,
      'it is too long',
    ],
  ];
  it.each(refused)('%s', (_what, text, why) => {
    expect(whyNotAList(text)).toBe(why);
  });

  it('is told from a list by one letter: every refusal above is of a text that differs from a list in one place', () => {
    // (Guards the table itself: a made-up list that was no list to begin with would prove nothing.)
    expect(whyNotAList(list())).toBeNull();
    expect(new Set(refused.map(([, , why]) => why)).size).toBeGreaterThan(12);
  });

  it('keeps what a name may have: a space that does not break, letters of other alphabets, signs', () => {
    const text = list([
      'Air',
      'Air «à la façon de…» №\u00a05 — Ария\tJ. Nobody\tNobodyJ/a\u00a0b\t103\tby4.0',
    ]);
    expect(whyNotAList(text)).toBeNull();
  });
});

describe('where a list sends the app', () => {
  // Each piece of a list is fetched from the library it stands under, at a
  // place the list names. A list that came from outside must not be able to
  // name a place that is somewhere else.
  const LIBRARIES = [
    'https://raw.githubusercontent.com/00sapo/OpenEWLD/',
    'https://raw.githubusercontent.com/OpenScore/Lieder/',
    'https://www.mutopiaproject.org/ftp/',
    'https://www.ibiblio.org/mutopia/ftp/',
    'https://sca.uwaterloo.ca/Mutopia/ftp/',
  ];
  const addressesOf = (text: string) => readCatalogue(text).flatMap(({ sites }) => sites.flat());

  it('is into its three libraries, for every piece of the list that travels with the app', () => {
    const all = addressesOf(readFileSync('src/content/catalogue.txt', 'utf8'));
    expect(all.length).toBeGreaterThan(3000);
    for (const address of all) {
      // (As a browser reads it: with every ".." followed.)
      const read = new URL(address).href;
      expect(
        LIBRARIES.some((library) => read.startsWith(library)),
        address,
      ).toBe(true);
    }
  });

  it('is into the library still where a place is written slyly: no sign in it is read as a way out, a question or another site', () => {
    const sly = [
      '%2e%2e/%2e%2e/%2e%2e/%2e%2e/somebody/else/main/x',
      '%2E%2E/%2E%2E/x',
      '.%2e/.%2e/x',
      'x?y=z/%2e%2e',
      'x#y/z',
      '@elsewhere.example/x',
      ':80/x',
      'x;y/..;/z',
      ' /x',
    ];
    for (const place of sly) {
      const text = list(
        ['A Made-up Song', `A Made-up Song\tSomebody Old\t${place}\tMAcIcA`],
        ['Abendlied', `Abendlied\tA. Composer\t${place}\tlc1234567.mxl`],
        ['Prelude', `Prelude\tJ. Nobody\t${place}\t101\t0`],
      );
      // Such a place is an odd name for a folder, and no more: the list is a list.
      expect(whyNotAList(text), place).toBeNull();
      const all = addressesOf(text);
      expect(all.length).toBeGreaterThan(7);
      for (const address of all) {
        const read = new URL(address);
        expect(
          LIBRARIES.some((library) => read.href.startsWith(library)),
          address,
        ).toBe(true);
        expect(read.search + read.hash + read.username + read.port, address).toBe('');
        expect(read.pathname, address).not.toMatch(/\/\.{1,2}(\/|$)/);
      }
    }
  });

  it('is nowhere for a place with a real way out: that is no list', () => {
    for (const place of ['../x', 'x/../../y', './x', 'x//y', '/x', 'x/', 'x\\..\\y'])
      expect(whyNotAList(list(['Prelude', `Prelude\tJ. Nobody\t${place}\t101\t0`])), place).toBe(
        'a piece is in no place',
      );
  });
});

describe('when a list was made', () => {
  it('is a day, or a day and a time of day, and later is more', () => {
    expect(whenMade('2026-12-24')).toBe(Date.UTC(2026, 11, 24));
    expect(whenMade('2026-12-24T23:59:59Z')).toBe(Date.UTC(2026, 11, 24, 23, 59, 59));
    expect(whenMade('2026-12-25')!).toBeGreaterThan(whenMade('2026-12-24T23:59:59Z')!);
    expect(whenMade('2028-02-29')).toBe(Date.UTC(2028, 1, 29));
  });
  it.each([
    '',
    '2026-12-24 ',
    '26-12-24',
    '2026-13-01',
    '2026-00-10',
    '2026-12-32',
    '2027-02-29',
    '2026-12-24T04:23Z',
    '2026-12-24T04:23:00',
    '2026-12-24T04:60:00Z',
    '2026-12-24T04:23:00+01:00',
    'tomorrow',
  ])('is not "%s"', (made) => {
    expect(whenMade(made)).toBeNull();
  });
});

describe('what a newer list has that an older one has not', () => {
  it('is nothing where only the libraries moved', () => {
    const newer = list(['@mutopia', `@mutopia ${'d'.repeat(40)}`], ['@made', '@made 2027-02-01']);
    expect(newIn(list(), newer)).toEqual([]);
  });
  it('is each piece in a new place, by its name and whose it is', () => {
    const newer = list(
      ['@end', 'Valse\tF. Somebody\tSomebodyF/valse\t104\t0\n@end 8'],
      [
        'Morgenlied',
        'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\tlc7654321.mscx\nNachtlied\tA. Composer\tComposer,_A/_/Nachtlied\tlc1.mxl',
      ],
    );
    expect(newIn(list(), newer)).toEqual([
      { title: 'Nachtlied', by: 'A. Composer' },
      { title: 'Valse', by: 'F. Somebody' },
    ]);
    expect(newIn(newer, list())).toEqual([]);
  });
  it('is not a piece that only got another name, and is a song that got another file', () => {
    const renamed = list(['Air', 'Air in G\tJ. Nobody\tNobodyJ/air\t103\tby4.0']);
    expect(newIn(list(), renamed)).toEqual([]);
    const typedAgain = list([
      'Morgenlied',
      'Morgenlied\tA. Composer\tComposer,_A/_/Morgenlied\tlc999.mxl',
    ]);
    expect(newIn(list(), typedAgain)).toEqual([{ title: 'Morgenlied', by: 'A. Composer' }]);
  });
  it('is not a piece of one library that stands where a piece of another does', () => {
    const newer = list([
      '@end',
      'Another One\tSomebody Old\tSomebody_Old/Another_One\t105\t0\n@end 8',
    ]);
    expect(newIn(list(), newer)).toEqual([{ title: 'Another One', by: 'Somebody Old' }]);
  });
});

describe('the line that names a published list', () => {
  const stamp = {
    made: '2027-01-05T04:23:00Z',
    pieces: 3617,
    bytes: 439501,
    sha256: 'ab'.repeat(32),
  };
  it('is read back as it was written', () => {
    expect(writeStamp(stamp)).toBe(
      `reprise-list 1 2027-01-05T04:23:00Z 3617 439501 ${'ab'.repeat(32)}\n`,
    );
    expect(readStamp(writeStamp(stamp))).toEqual({
      ...stamp,
      madeAt: Date.UTC(2027, 0, 5, 4, 23, 0),
    });
  });
  it.each([
    ['nothing', ''],
    ['a page', '<html>Not found</html>\n'],
    [
      'a line of another shape of list',
      writeStamp(stamp).replace('reprise-list 1', 'reprise-list 2'),
    ],
    ['a line without its end', writeStamp(stamp).slice(0, -1)],
    ['two lines', `${writeStamp(stamp)}${writeStamp(stamp)}`],
    ['a line with a day that no month has', writeStamp({ ...stamp, made: '2027-02-30' })],
    [
      'a line with a fingerprint that is too short',
      writeStamp({ ...stamp, sha256: 'ab'.repeat(31) }),
    ],
    ['a line with a fingerprint in capitals', writeStamp({ ...stamp, sha256: 'AB'.repeat(32) })],
    ['a line with a length that is no number', writeStamp(stamp).replace(' 439501 ', ' 4e5 ')],
    ['a line with more in it', writeStamp(stamp).replace('\n', ' more\n')],
  ])('is not %s', (_what, text) => {
    expect(readStamp(text)).toBeNull();
  });
});
