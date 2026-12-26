import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { branchFiles, hasMoved, whichIsOut, whyNotPublished } from '../scripts/list';
import { whyNotAList } from '../src/engine/songs/freshlist';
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
  it('is no while one of them does not answer, whatever the others did: the list is made from all three', () => {
    const { moved, said } = hasMoved(STATES, { ...STATES, lieder: null, mutopia: 'd'.repeat(40) });
    expect(moved).toBe(false);
    expect(said).toEqual([
      'leadsheets: as in the list',
      'lieder: did not answer',
      'mutopia: has moved',
    ]);
  });
});

describe('a new list goes out', () => {
  it('when it is a list, newer than the one that is out, and has lost nothing', () => {
    expect(whyNotPublished(list('2027-01-02'), OWN)).toBeNull();
    const grown = list('2027-01-02', { leadsheets: 50, lieder: 103, mutopia: 201 });
    expect(whyNotPublished(grown, OWN)).toBeNull();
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
  it('when one library has lost more than a fiftieth of its pieces, even if the others have grown', () => {
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 48, lieder: 120, mutopia: 220 }), OWN),
    ).toBe('The new list is refused: leadsheets had 50 pieces and now has 48.');
    expect(
      whyNotPublished(list('2027-01-02', { leadsheets: 50, lieder: 100, mutopia: 195 }), OWN),
    ).toBe('The new list is refused: mutopia had 200 pieces and now has 195.');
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
});

// ---- the places where the same thing is written twice -----------------------------------
// The app, the script that makes the list, the script that puts it on its branch and the
// job are four files in three languages. What they must agree on is checked here.

const text = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const JOB = text('.github/workflows/list.yml');
/** One job of the workflow, from its name to the next job or the end. */
const jobOf = (name: string) =>
  new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`).exec(JOB)?.[1] ?? '';

describe('the app, the job and its scripts', () => {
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
});
