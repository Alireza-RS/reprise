// Hooktheory, a collection of newer songs whose chords its members have typed
// in. It answers two questions about a pattern: which songs go that way, and
// what comes next in them. It asks for an account, which is free there. All
// else on the page works without one.
//
// The name and the password go there once and are kept nowhere. What comes
// back is a pass for about an hour. It stays in memory until the app is
// closed: not in the record, which may be copied to other places, and not in
// the browser's storage, which other pages can read.

import { signal } from '@preact/signals';
import { askFor, NoAnswer, type Sent } from '../../app/host';
import { decodeText } from '../../engine/files/xml';
import type { Degree } from '../../engine/music/degrees';
import { idOf, readNext, readSongs, type TheirSong } from '../../engine/songs/trends';

const API = 'https://api.hooktheory.com/v1';
/** It lets an account ask ten questions in ten seconds. */
const APART = 1100;
/** How many songs come with one answer. */
export const PAGE = 20;

export const pass = signal<{ name: string; token: string } | null>(null);

/** Why it gave no answer, for the learner. */
export class Trouble extends Error {
  constructor(readonly why: 'offline' | 'refused' | 'unknown' | 'expired' | 'busy') {
    super(why);
  }
}

const later = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
let turn: Promise<unknown> = Promise.resolve();
let last = -Infinity;

/** One question after another, and never more of them than it allows. */
function inTurn<T>(question: () => Promise<T>): Promise<T> {
  const mine = turn.then(async () => {
    await later(Math.max(0, APART - (performance.now() - last)));
    last = performance.now();
    return question();
  });
  turn = mine.catch(() => undefined);
  return mine;
}

async function ask(path: string, sent: Sent): Promise<unknown> {
  try {
    const answer = await inTurn(() => askFor(`${API}/${path}`, undefined, sent));
    return JSON.parse(decodeText(answer)) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError) throw new Trouble('refused');
    if (!(error instanceof NoAnswer)) throw error;
    if (error.why === 'offline') throw new Trouble('offline');
    if (error.status === 429) throw new Trouble('busy');
    throw new Trouble(error.status === 401 || error.status === 403 ? 'unknown' : 'refused');
  }
}

export async function signIn(name: string, password: string): Promise<void> {
  const answer = (await ask('users/auth', { json: { username: name, password } })) as {
    activkey?: unknown;
  } | null;
  const token = answer?.activkey;
  if (typeof token !== 'string' || !token) throw new Trouble('unknown');
  pass.value = { name, token };
}

export function signOut(): void {
  pass.value = null;
}

async function askWithPass(path: string): Promise<unknown> {
  if (!pass.value) throw new Trouble('expired');
  try {
    return await ask(path, { headers: { Authorization: `Bearer ${pass.value.token}` } });
  } catch (error) {
    // A pass that was good once has run out.
    if (error instanceof Trouble && error.why === 'unknown') {
      signOut();
      throw new Trouble('expired');
    }
    throw error;
  }
}

/** The pattern as it is asked for. Null when a chord of it has no number there. */
export function asTheirs(pattern: readonly Degree[]): string[] | null {
  const ids = pattern.map(idOf);
  return ids.every((id) => id !== null) ? ids : null;
}

const asPath = (ids: readonly string[]) => encodeURIComponent(ids.join(','));

/** The songs that go this way, twenty at a time. The first page is 1. */
export async function songsWith(ids: readonly string[], page: number): Promise<TheirSong[]> {
  return readSongs(await askWithPass(`trends/songs?cp=${asPath(ids)}&page=${page}`));
}

export async function nextAfter(
  ids: readonly string[],
): Promise<{ degree: Degree; share: number }[]> {
  return readNext(await askWithPass(`trends/nodes?cp=${asPath(ids)}`));
}

/** Its own page for a pattern, for whoever would sooner look there. */
export const pageFor = (ids: readonly string[]): string =>
  `https://www.hooktheory.com/trends#node=${ids.join('.')}&key=C`;
