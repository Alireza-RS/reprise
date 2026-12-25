// Other sites, as the tests have them. No test asks a real one: what a library
// answers is made up here, and so is every tune in it.

import type { Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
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
