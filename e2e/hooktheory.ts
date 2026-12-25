// Hooktheory as its guide describes it: a sign-in that gives a pass for about
// an hour, and two questions that want to see it. Nothing here is from the
// real site. Its songs, and how often one chord follows another, are made up.

import type { Answer, Question } from './web';

// Neither of these is found anywhere else, so that a trace of them is one.
export const PASSWORD = 'a word for the test only 5802';
export const WRONG = 'another word for the test only 7391';

interface Asked {
  path: string;
  query: Record<string, string>;
  method: string;
  /** What was sent along with it. */
  body: string;
  pass: string;
}

export class Hooktheory {
  /** What it was asked, in the order it came. */
  readonly asked: Asked[] = [];
  /** The passes it has given out. */
  readonly passes: string[] = [];
  /** Whether the last one of them has run out. */
  hasRunOut = false;
  /** What it answers to everything, where a test wants it to be out of order. */
  only: Answer | null = null;
  /** How many songs it has for any pattern. */
  songs = 23;

  /** Stands in for the site. Every other site has nothing. */
  answer = (url: string, { method, headers, body }: Question): Answer => {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname !== 'api.hooktheory.com') return 404;
    const path = pathname.replace(/^\/v1\//, '');
    const pass = (headers['authorization'] ?? '').replace('Bearer ', '');
    this.asked.push({ path, query: Object.fromEntries(searchParams), method, body, pass });
    if (this.only !== null) return this.only;
    if (path === 'users/auth') {
      if (method !== 'POST' || !headers['content-type']?.startsWith('application/json')) return 400;
      const { username, password } = JSON.parse(body) as Record<string, string>;
      if (password !== PASSWORD) return 401;
      this.passes.push(`pass-${this.passes.length + 1}-of-${username}`);
      this.hasRunOut = false;
      return JSON.stringify({ id: 1, username, activkey: this.passes.at(-1) });
    }
    if (method !== 'GET' || this.hasRunOut || pass !== this.passes.at(-1)) return 401;
    if (path === 'trends/nodes')
      return JSON.stringify([
        { chord_ID: '4', chord_HTML: 'IV', probability: 0.4, child_path: '' },
        { chord_ID: '47', chord_HTML: 'IV<sup>7</sup>', probability: 0.05, child_path: '' },
        { chord_ID: 'b7', chord_HTML: '&#9837;VII', probability: 0.25, child_path: '' },
        { chord_ID: '1', chord_HTML: 'I', probability: 0.004, child_path: '' },
      ]);
    if (path !== 'trends/songs') return 404;
    const from = 20 * (Number(searchParams.get('page') ?? 1) - 1);
    return JSON.stringify(
      Array.from({ length: Math.max(0, Math.min(20, this.songs - from)) }, (_, i) => ({
        artist: 'Nobody at All',
        song: `Made-up Song ${from + i + 1}`,
        section: i % 2 ? 'Chorus' : 'Verse',
        url: `https://www.hooktheory.com/theorytab/view/nobody-at-all/made-up-song-${from + i + 1}`,
      })),
    );
  };
}
