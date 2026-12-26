import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { branchFiles, hasMoved, HOMES, whichIsOut, whyNotPublished } from '../scripts/list';
import { factsOf, readStamp, statesOf, UNSEEN, whyNotAList } from '../src/engine/songs/freshlist';
import { LIST_NAME, STAMP_NAME } from '../src/engine/songs/looking';

// A made-up list of the shape that scripts/libraries.mjs writes, with as many pieces as are asked for.
const STATES = { leadsheets: 'a'.repeat(40), lieder: 'b'.repeat(40), mutopia: 'c'.repeat(40) };
function list(
  made: string,
  counts = { leadsheets: 50, lieder: 100, mutopia: 200 },
  extra = '',
): string {
  const lines = [`@made ${made}`, `@leadsheets ${STATES.leadsheets}`];
  for (let i = 0; i < counts.leadsheets; i += 1)
    lines.push(`Song ${i}\tSomebody Old\tSomebody_Old/Song_${i}`);
  lines.push(`@lieder ${STATES.lieder}`);
  for (let i = 0; i < counts.lieder; i += 1)
    lines.push(`Lied ${i}\tA. Composer\tComposer,_A/_/Lied_${i}\tlc${i}.mxl`);
  lines.push(`@mutopia ${STATES.mutopia}`);
  for (let i = 0; i < counts.mutopia; i += 1)
    lines.push(`Piece ${i}\tJ. Nobody\tNobodyJ/piece-${i}\t${i + 1}\t0`);
  if (extra) lines.push(extra);
  const pieces = counts.leadsheets + counts.lieder + counts.mutopia + (extra ? 1 : 0);
  return `${lines.join('\n')}\n@end ${pieces}\n`;
}
const OWN = list('2027-01-01');

describe('the list that is out', () => {
  it('is the one that travels with the app where the branch has none, or something that is no list', () => {
    expect(whichIsOut(OWN, null)).toBe(OWN);
    expect(whichIsOut(OWN, '')).toBe(OWN);
    expect(whichIsOut(OWN, list('2027-02-01').slice(0, 500))).toBe(OWN);
  });
  it('is the newer of the two', () => {
    const newer = list('2027-02-01');
    const older = list('2026-12-01');
    expect(whichIsOut(OWN, newer)).toBe(newer);
    expect(whichIsOut(OWN, older)).toBe(OWN);
    // (A release that brings a list of the very same moment has the last word.)
    expect(
      whichIsOut(OWN, list('2027-01-01', undefined, 'More\tJ. Nobody\tNobodyJ/more\t999\t0')),
    ).toBe(OWN);
  });
});

describe('whether a library has moved', () => {
  it('is no where all three are in the state the list has them in', () => {
    expect(hasMoved(STATES, STATES)).toEqual({
      moved: false,
      said: ['leadsheets: as in the list', 'lieder: as in the list', 'mutopia: as in the list'],
    });
  });
  it('is yes where one of them is in another', () => {
    const { moved, said } = hasMoved(STATES, { ...STATES, mutopia: 'd'.repeat(40) });
    expect(moved).toBe(true);
    expect(said[2]).toBe('mutopia: has moved');
  });
  it('is no while one of them does not answer, whatever the others did: the list is made from all three', () => {
    const { moved, said } = hasMoved(STATES, { ...STATES, lieder: null, mutopia: 'd'.repeat(40) });
    expect(moved).toBe(false);
    expect(said).toEqual([
      'leadsheets: as in the list',
      'lieder: did not answer',
      'mutopia: has moved',
    ]);
  });
  it('asks the three libraries that the list is made from', () => {
    expect(Object.keys(HOMES)).toEqual(Object.keys(statesOf(OWN)));
    for (const home of Object.values(HOMES))
      expect(home).toMatch(/^https:\/\/github\.com\/[\w-]+\/[\w-]+$/);
  });
});

describe('a new list goes out', () => {
  it('when it is a list, newer than the one that is out, and has lost nothing', () => {
    expect(whyNotPublished(list('2027-01-02'), OWN)).toBeNull();
    const grown = list('2027-01-02', { leadsheets: 50, lieder: 103, mutopia: 201 });
    expect(whyNotPublished(grown, OWN)).toBeNull();
  });
  it('also when a library has lost a piece or two, as libraries do', () => {
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 49, lieder: 98, mutopia: 196 }), OWN),
    ).toBeNull();
  });
});

describe('a new list does not go out', () => {
  it('when it is no list', () => {
    expect(whyNotPublished(list('2027-01-02').slice(0, 900), OWN)).toBe(
      'The new list is refused: it does not end where a list ends.',
    );
    expect(whyNotPublished(list('2027-01-02').replace('\t1\t0', '\t1\tnc4.0'), OWN)).toBe(
      'The new list is refused: the terms of a piece are not among the known ones.',
    );
  });
  it('when it is no newer than the one that is out', () => {
    expect(whyNotPublished(list('2027-01-01'), OWN)).toBe(
      'The new list is no newer than the one that is out.',
    );
    expect(whyNotPublished(list('2026-12-31T23:59:59Z'), OWN)).toBe(
      'The new list is no newer than the one that is out.',
    );
  });
  it('when one library has lost more than a fiftieth of its pieces, even if the others have grown', () => {
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 48, lieder: 120, mutopia: 220 }), OWN),
    ).toBe('The new list is refused: leadsheets had 50 pieces and now has 48.');
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 50, lieder: 100, mutopia: 195 }), OWN),
    ).toBe('The new list is refused: mutopia had 200 pieces and now has 195.');
  });
  it('when it has lost more than a fiftieth of all its pieces', () => {
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 49, lieder: 98, mutopia: 195 }), OWN),
    ).toBe('The new list is refused: it has lost too many pieces.');
  });
});

describe('what goes on the branch', () => {
  const fresh = list(
    '2027-01-05T04:23:00Z',
    undefined,
    'Ария №\u00a05\tJ. Nobody\tNobodyJ/aria\t999\t0',
  );
  const files = branchFiles(fresh, 'https://github.com/somebody/their-copy');

  it('is the list byte for byte, the line that names it, and a page that says what the branch is', () => {
    expect(Object.keys(files)).toEqual([LIST_NAME, STAMP_NAME, 'README.md']);
    expect(files[LIST_NAME]).toBe(fresh);
    expect(whyNotAList(files[LIST_NAME]!)).toBeNull();
  });
  it('names the list by its length in bytes and its fingerprint, as the app will take them', () => {
    const stamp = readStamp(files[STAMP_NAME]!)!;
    const bytes = new TextEncoder().encode(fresh);
    expect(stamp).toEqual({
      ...factsOf(fresh),
      bytes: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
    // (Letters of other alphabets take more than one byte: the length is not the number of letters.)
    expect(stamp.bytes).toBeGreaterThan(fresh.length);
  });
  it('says on its page how many pieces there are, of which day, and whose copy of the app this is', () => {
    const page = files['README.md']!;
    expect(page).toContain('It has 351 pieces, as three free libraries stood on 2027-01-05.');
    expect(page).toContain('[Reprise](https://github.com/somebody/their-copy)');
    expect(page).toContain('`catalogue-1.txt`');
    expect(page).toContain('`catalogue-1.stamp`');
  });
});

// ---- the places where the same thing is written twice -----------------------------------
// The app, the script that makes the list, the script that puts it on its branch and the
// job are four files in three languages. What they must agree on is checked here.

const text = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const JOB = text('.github/workflows/list.yml');
const PUT = text('scripts/put-list.sh');
/** One job of the workflow, from its name to the next job or the end. */
const jobOf = (name: string) =>
  new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`).exec(JOB)?.[1] ?? '';

describe('the app, the job and its scripts', () => {
  it('mean the same branch', () => {
    // The app reads from it, the script writes to it, the job reads what is on it.
    expect(text('src/features/songs/fresh.ts')).toContain('home: `${KEPT_AT}/lists`');
    expect(PUT).toContain('"$state:refs/heads/lists"');
    expect(JOB.match(/git fetch --quiet --depth 1 origin lists\b/g)).toHaveLength(2);
  });

  it('mean the same two files', () => {
    expect(PUT).toContain(`for file in ${LIST_NAME} ${STAMP_NAME} README.md; do`);
    expect(Object.keys(branchFiles(OWN, 'https://github.com/somebody/reprise'))).toEqual([
      LIST_NAME,
      STAMP_NAME,
      'README.md',
    ]);
    expect(JOB.match(new RegExp(`FETCH_HEAD:${LIST_NAME.replace('.', '\\.')} `, 'g'))).toHaveLength(
      2,
    );
  });

  it('put the files on the branch byte for byte, whatever git is set to do with line ends', () => {
    expect(PUT).toContain('git hash-object -w --no-filters "$folder/$file"');
  });

  it('take the same signs out of a name that a list is refused for', () => {
    const inScript = /const UNSEEN =\s*(?:\/\/[^\n]*\n\s*)*\/(\[[^\n]+\])\/g;/.exec(
      text('scripts/libraries.mjs'),
    )?.[1];
    expect(inScript).toBe(UNSEEN.source);
  });

  it('read the libraries in a job that may write nothing, and write in a job that reads only our own text', () => {
    // Whatever is not said otherwise may only read.
    expect(JOB).toMatch(/\npermissions:\n  contents: read\n/);
    const [make, publish] = [jobOf('make'), jobOf('publish')];
    expect(make).not.toBe('');
    expect(publish).not.toBe('');
    // The first job fetches other people's files and installs what the list maker needs. It is given no more than reading.
    expect(make).toContain('git clone');
    expect(make).toContain('npm ci');
    expect(make).not.toContain('permissions:');
    expect(make).not.toContain('put-list.sh');
    expect(make).not.toContain('git push');
    // The second may write. It fetches nobody's files, installs nothing, and checks the text before it writes.
    expect(publish).toMatch(/\n    permissions:\n      contents: write\n/);
    expect(publish).toContain('needs: make');
    expect(publish).toContain("if: needs.make.outputs.moved == 'true'");
    for (const not of ['git clone', 'npm ci', 'npm install', 'libraries.mjs'])
      expect(publish, not).not.toContain(not);
    const [check, put] = [
      publish.indexOf('scripts/list.ts publish'),
      publish.indexOf('put-list.sh'),
    ];
    expect(check).toBeGreaterThan(0);
    expect(put).toBeGreaterThan(check);
    // Nothing else in the repository writes to the branch.
    expect(text('.github/workflows/deploy.yml')).not.toContain('lists');
  });

  it('look once a day, at a minute that is not the full hour, and can be started by hand', () => {
    expect(JOB).toMatch(/\n  schedule:\n(?:\s*#[^\n]*\n)*\s*- cron: '23 4 \* \* \*'\n/);
    expect(JOB).toContain('\n  workflow_dispatch:\n');
  });

  it('ask the libraries at the addresses the list maker is given clones of', () => {
    for (const home of Object.values(HOMES))
      expect(JOB).toContain(`git clone --quiet --depth 1 ${home} `);
  });
});
