// Other sites, as the tests have them. No test asks a real one: what a library
// answers is made up here, and so is every tune in it.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
import { factsOf, writeStamp } from '../src/engine/songs/freshlist';
import { midiOf } from '../tests/helpers/midi';
import { museScoreOf } from '../tests/helpers/musescore';
import { musicXmlOf } from '../tests/helpers/musicxml';
import { zipOf } from '../tests/helpers/zip';

/** Its text or its bytes, a number for a status without them, or a site that does not let a web page read its answer. */
export type Answer = string | Uint8Array | number | 'not for web pages' | 'silence';

/** What a site is sent besides the address. */
export interface Question {
  method: string;
  headers: Record<string, string | undefined>;
  body: string;
}

/**
 * Stands in for every site but the app's own. Returns the addresses that are
 * asked, as they come.
 */
export async function installWeb(
  page: Page,
  answer: (url: string, question: Question) => Answer = plenty,
): Promise<string[]> {
  const asked: string[] = [];
  await page.context().route(/^https?:\/\/(?!localhost[:/])/, async (route) => {
    const request = route.request();
    const url = decodeURIComponent(request.url());
    asked.push(url);
    const it = answer(url, {
      method: request.method(),
      headers: request.headers(),
      body: request.postData() ?? '',
    });
    if (it === 'silence') return route.abort('connectionrefused');
    // The browser gives an answer to a page only if the site says in it that this page may have it.
    const headers = {
      'access-control-allow-origin': it === 'not for web pages' ? 'https://elsewhere.example' : '*',
    };
    if (typeof it === 'number') return route.fulfill({ status: it, headers, body: '' });
    const body = typeof it === 'string' ? it : Buffer.from(it);
    return route.fulfill({ status: 200, headers, body });
  });
  return asked;
}

/** A tune to begin with, made up. */
export const EASY = `X:1
T:A Made-up Tune
M:3/4
L:1/4
Q:1/4=90
K:G
G A B | d2 B | A3 | G2 z |
G A B | d2 B | A2 F | G3 |]
`;

/** A tune as the packed MusicXML that notation programs save. */
export const mxl = (abc: string) =>
  zipOf({
    'META-INF/container.xml':
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>',
    'score.xml': musicXmlOf(readAbc(abc)),
  });

/** A library's answer to any of its files: the same tune, in the form that the address asks for. */
export const inKind = (url: string, abc: string): Answer =>
  /\.mxl$/.test(url)
    ? mxl(abc)
    : /\.mscx$/.test(url)
      ? museScoreOf(readAbc(abc))
      : /\.mid$/.test(url)
        ? midiOf(readAbc(abc))
        : 404;

export const isFolk = (url: string) => url.startsWith('https://thesession.org/');
export const isPrinted = (url: string) => url.startsWith('https://imslp.org/');

/** Two folk tunes, and what the site says of either of them. */
export const FOLK = {
  found: {
    tunes: [
      { id: 77, name: 'The Pretend Reel', type: 'reel' },
      { id: 78, name: 'Pretending Jig', type: 'jig' },
    ],
  },
  one: {
    name: 'The Pretend Reel',
    type: 'reel',
    settings: [
      { id: 1, key: 'Gmajor', abc: 'G2BG dGBG|A2cA eAcA|G2BG dGBG|A2FA G4|' },
      { id: 2, key: 'Gmajor', abc: 'GABG dGBG|ABcA eAcA|GABG dGBG|AcFA G2z2|' },
    ],
  },
};
export const PRINTED = {
  query: {
    search: [{ title: 'Pretend Pieces, Op.0 (Nobody, N.)' }, { title: 'Category:Nobody' }],
  },
};

/** Every library has whatever it is asked for. */
export function plenty(url: string): Answer {
  if (isFolk(url)) return JSON.stringify(/search/.test(url) ? FOLK.found : FOLK.one);
  if (isPrinted(url)) return JSON.stringify(PRINTED);
  return inKind(url, EASY);
}

/** No library has it. */
export function nothing(url: string): Answer {
  if (isFolk(url)) return JSON.stringify({ tunes: [] });
  if (isPrinted(url)) return JSON.stringify({ query: { search: [] } });
  return 404;
}

// ---- the list of free pieces, where the app's code is kept ------------------------------

/**
 * Where the code of the copy under test is kept, as its build was told
 * (build/facts.ts): a copy built in somebody's fork names the fork.
 */
const SOURCE =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : (JSON.parse(readFileSync('brand.json', 'utf8')) as { source: string }).source;
/**
 * The folder the daily job puts the list in (.github/workflows/list.yml): the
 * branch "lists" of that repository, as a site that hands out single files
 * has it. Written out here, apart from the app's code: the app and the job
 * must mean the same place.
 */
export const LIST_HOME = `${SOURCE.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/lists`;

/** Whether an address asks the place the app's code is kept at for the list of free pieces, or for the line that names it. */
export const isForTheList = (url: string) =>
  /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/lists\/catalogue-1\.(txt|stamp)$/.test(
    url,
  );
export const isTheStamp = (url: string) => isForTheList(url) && url.endsWith('.stamp');
/**
 * What was asked besides that. Whoever opens "Find a song" has the app look for
 * a newer list once a day (e2e/newlist.spec.ts says what it asks and when), so
 * a test that counts what a search asks sets that one question aside.
 */
export const butTheList = (asked: readonly string[]) => asked.filter((url) => !isForTheList(url));

/** Two pieces that no library has: a song with piano, which a web page can fetch, and a piece for the piano. */
export const NEW_SONG =
  'Lied von Niemand\tN. Niemand\tNiemand,_N/_/Lied_von_Niemand\tlc9900001.mxl';
export const NEW_PIECE =
  'A Waltz That Nobody Wrote\tN. Nobody\tNobodyN/waltz-nobody\t9901\t0\t\tPiano\tA Typist\t0';

/** The day and hour of a list that is newer than the app's own, whenever the app was built. */
export const LATER = '2031-03-01T04:23:00Z';

/**
 * The list the app was built with as it could be a while later: made on
 * another day, with songs and pieces more.
 */
export function laterList(
  made = LATER,
  songs: readonly string[] = [NEW_SONG],
  pieces: readonly string[] = [NEW_PIECE],
): string {
  const lines = readFileSync('src/content/catalogue.txt', 'utf8').trimEnd().split('\n');
  lines[0] = `@made ${made}`;
  const before = Number(lines.pop()!.slice(5));
  lines.splice(
    lines.findIndex((line) => line.startsWith('@mutopia ')),
    0,
    ...songs,
  );
  lines.push(...pieces, `@end ${before + songs.length + pieces.length}`);
  return `${lines.join('\n')}\n`;
}

/** The line that names a list, as the daily job writes it beside the list. */
export function stampOf(list: string): string {
  const bytes = new TextEncoder().encode(list);
  const { made, pieces } = factsOf(list);
  return writeStamp({
    made,
    pieces,
    bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

/**
 * What the place the app's code is kept at answers when this list lies there,
 * with this line beside it. Everything else is answered as `otherwise` says.
 */
export const withList =
  (list: string, stamp = stampOf(list), otherwise: (url: string) => Answer = nothing) =>
  (url: string): Answer =>
    isTheStamp(url) ? stamp : isForTheList(url) ? list : otherwise(url);
