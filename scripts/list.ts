// What the daily job does with the list of free pieces
// (.github/workflows/list.yml). Two steps in two jobs, and only the second of
// them may write to the repository:
//
//   node --import ./scripts/as-ts.mjs scripts/list.ts moved [the list that is out]
//     Asks the three libraries for their newest state and says whether one of
//     them is in another state than the list has it. Writes "moved=true" or
//     "moved=false" for the job.
//
//   node --import ./scripts/as-ts.mjs scripts/list.ts publish <new list> <folder> [the list that is out]
//     Refuses a new list that is not exactly a list, that is no newer than the
//     one that is out, or that has lost pieces. Otherwise writes into the
//     folder what goes on the branch: the list, the line that names it, and a
//     page that says what the branch is.
//
// "The list that is out" is the one on the branch where there is one and it is
// newer than the one that travels with the app, and otherwise that one.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  countsOf,
  factsOf,
  newIn,
  SHELVES,
  statesOf,
  whyNotAList,
  writeStamp,
  type Shelf,
} from '../src/engine/songs/freshlist.ts';
import { LIST_NAME, STAMP_NAME } from '../src/engine/songs/looking.ts';

/** Where the three libraries are kept. scripts/libraries.mjs reads clones of these. */
export const HOMES: Readonly<Record<Shelf, string>> = {
  leadsheets: 'https://github.com/00sapo/OpenEWLD',
  lieder: 'https://github.com/OpenScore/Lieder',
  mutopia: 'https://github.com/MutopiaProject/MutopiaProject',
};

/** A library may lose this share of its pieces from one list to the next, and no more: more is a broken clone or a broken script, not news. */
const MAY_LOSE = 0.02;

/** The list that apps use now: the published one where it is a list and the newer of the two. */
export function whichIsOut(bundled: string, published: string | null): string {
  if (published === null || whyNotAList(published) !== null) return bundled;
  return factsOf(published).madeAt > factsOf(bundled).madeAt ? published : bundled;
}

/** Whether a library is in another state than the list has it, and what to say of each. A library that did not answer has not moved. */
export function hasMoved(
  out: Readonly<Record<Shelf, string>>,
  now: Readonly<Record<Shelf, string | null>>,
): { moved: boolean; said: string[] } {
  const said = SHELVES.map((shelf) =>
    now[shelf] === null
      ? `${shelf}: did not answer`
      : now[shelf] === out[shelf]
        ? `${shelf}: as in the list`
        : `${shelf}: has moved`,
  );
  const answered = SHELVES.every((shelf) => now[shelf] !== null);
  // The list is made from all three. Where one is away, tomorrow is early enough.
  return { moved: answered && SHELVES.some((shelf) => now[shelf] !== out[shelf]), said };
}

/** Why a new list does not go out, or null when it does. */
export function whyNotPublished(fresh: string, out: string): string | null {
  const before = countsOf(out);
  const least = Math.ceil(factsOf(out).pieces * (1 - MAY_LOSE));
  const why = whyNotAList(fresh, least);
  if (why) return `The new list is refused: ${why}.`;
  if (factsOf(fresh).madeAt <= factsOf(out).madeAt)
    return 'The new list is no newer than the one that is out.';
  const now = countsOf(fresh);
  for (const shelf of SHELVES)
    if (now[shelf] < Math.ceil(before[shelf] * (1 - MAY_LOSE)))
      return `The new list is refused: ${shelf} had ${before[shelf]} pieces and now has ${now[shelf]}.`;
  return null;
}

const fingerprint = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** What goes on the branch for a list: each file's name and what is in it. */
export function branchFiles(fresh: string, repository: string): Record<string, string> {
  const { made, pieces } = factsOf(fresh);
  const bytes = new TextEncoder().encode(fresh);
  return {
    [LIST_NAME]: fresh,
    [STAMP_NAME]: writeStamp({
      made,
      pieces,
      bytes: bytes.byteLength,
      sha256: fingerprint(bytes),
    }),
    'README.md': [
      '# The list of free pieces',
      '',
      `This branch holds one thing: the list of the free pieces of music that [Reprise](${repository})`,
      `can look up. It has ${pieces.toLocaleString('en-GB')} pieces, as three free libraries stood on ${made.slice(0, 10)}.`,
      '',
      `- \`${LIST_NAME}\` is the list, one piece to a line.`,
      `- \`${STAMP_NAME}\` is one line that names it: when it was made, how many pieces it has, how`,
      '  long it is, and its fingerprint (SHA-256).',
      '',
      'A job in the repository makes both on every day on which one of the libraries has changed',
      '(`.github/workflows/list.yml` on the main branch). The app looks here for a newer list than the',
      'one it was built with. Nothing here is written by hand.',
      '',
      'The libraries are [OpenEWLD](https://github.com/00sapo/OpenEWLD),',
      '[OpenScore Lieder](https://github.com/OpenScore/Lieder) and the',
      '[Mutopia Project](https://www.mutopiaproject.org). The list holds what their pieces are called',
      'and where they are. The music itself stays with them.',
      '',
    ].join('\n'),
  };
}

// ---- run as a script ------------------------------------------------------------------

/** Text that is really text: a file that is not UTF-8 is no list. */
const read = (path: string) => new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
const readIfThere = (path: string | undefined) => {
  if (!path || !existsSync(path)) return null;
  try {
    return read(path);
  } catch {
    return null;
  }
};

function newestState(home: string): string | null {
  try {
    const answer = execFileSync('git', ['ls-remote', home, 'HEAD'], {
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return /^([0-9a-f]{40})\tHEAD$/m.exec(answer)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** A line for the page that the job shows of itself, and for whoever reads its log. */
function say(line: string): void {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

function main([step, ...rest]: string[]): number {
  const bundled = read(fileURLToPath(new URL('../src/content/catalogue.txt', import.meta.url)));
  if (step === 'moved') {
    const out = whichIsOut(bundled, readIfThere(rest[0]));
    const now = Object.fromEntries(
      SHELVES.map((shelf) => [shelf, newestState(HOMES[shelf])]),
    ) as Record<Shelf, string | null>;
    const { moved, said } = hasMoved(statesOf(out), now);
    say(`The list that is out is of ${factsOf(out).made}.`);
    said.forEach((line) => say(`- ${line}`));
    say(moved ? 'So the list is made anew.' : 'So nothing is done today.');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `moved=${moved}\n`);
    return 0;
  }
  if (step === 'publish' && rest[0] && rest[1]) {
    const [freshAt, folder, outAt] = rest as [string, string, string?];
    const out = whichIsOut(bundled, readIfThere(outAt));
    let fresh: string;
    try {
      fresh = read(freshAt);
    } catch {
      say('The new list is refused: it is not text.');
      return 1;
    }
    const why = whyNotPublished(fresh, out);
    if (why) {
      say(why);
      return 1;
    }
    const repository = `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY ?? ''}`;
    mkdirSync(folder, { recursive: true });
    for (const [name, text] of Object.entries(branchFiles(fresh, repository)))
      writeFileSync(join(folder, name), text);
    const added = newIn(out, fresh);
    say(`The new list is of ${factsOf(fresh).made} and has ${factsOf(fresh).pieces} pieces.`);
    say(
      added.length
        ? `New in it: ${added.length}.`
        : 'No piece in it is new: a library has changed in another way.',
    );
    added.slice(0, 40).forEach(({ title, by }) => say(`- ${by ? `${title}, ${by}` : title}`));
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `made=${factsOf(fresh).made}\n`);
    return 0;
  }
  console.error(
    'Say what to do: "moved [list that is out]" or "publish <new list> <folder> [list that is out]".',
  );
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
