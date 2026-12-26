import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { factsOf, whyNotAList, writeStamp } from '../src/engine/songs/freshlist';
import {
  LIST_NAME,
  listNow,
  lookForNewer,
  LOOKS_EVERY,
  STAMP_NAME,
  type Came,
  type KeptList,
  type ListPlace,
} from '../src/engine/songs/looking';

// Made-up lists of the shape that scripts/libraries.mjs writes. Nothing in them is a real piece.
const STATES = { leadsheets: 'a'.repeat(40), lieder: 'b'.repeat(40), mutopia: 'c'.repeat(40) };
function list(made: string, mutopia = 20, more: string[] = []): string {
  const lines = [`@made ${made}`, `@leadsheets ${STATES.leadsheets}`];
  for (let i = 0; i < 5; i += 1) lines.push(`Song ${i}\tSomebody Old\tSomebody_Old/Song_${i}`);
  lines.push(`@lieder ${STATES.lieder}`);
  for (let i = 0; i < 5; i += 1)
    lines.push(`Lied ${i}\tA. Composer\tComposer,_A/_/Lied_${i}\tlc${i}.mxl`);
  lines.push(`@mutopia ${STATES.mutopia}`);
  for (let i = 0; i < mutopia; i += 1)
    lines.push(`Piece ${i}\tJ. Nobody\tNobodyJ/piece-${i}\t${i + 1}\t0`);
  lines.push(...more);
  return `${lines.join('\n')}\n@end ${10 + mutopia + more.length}\n`;
}
const OWN = list('2027-01-01');
const NEWER = list('2027-01-08T04:23:00Z', 20, ['Valse\tF. Somebody\tSomebodyF/valse\t104\t0']);
const NEWEST = list('2027-01-20T04:23:00Z', 20, [
  'Valse\tF. Somebody\tSomebodyF/valse\t104\t0',
  'Nocturne\tF. Somebody\tSomebodyF/nocturne\t105\tsa4.0',
]);

const HOME = 'https://raw.example/somebody/their-copy/lists';
const bytesOf = (text: string) => new TextEncoder().encode(text);
const fingerprint = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
/** The line that names a list, as the job writes it. */
function stampFor(text: string, wrong: Partial<Parameters<typeof writeStamp>[0]> = {}): string {
  const bytes = bytesOf(text);
  const { made, pieces } = factsOf(text);
  return writeStamp({
    made,
    pieces,
    bytes: bytes.byteLength,
    sha256: fingerprint(bytes),
    ...wrong,
  });
}

interface Start {
  own?: string;
  kept?: KeptList | null;
  looked?: number | null;
}
/** A device with a store and a clock, and a place that has what is put there. */
function world({ own = OWN, kept = null, looked = null }: Start = {}) {
  const state = { kept, looked, clock: Date.UTC(2027, 0, 10, 12), cannotRead: false };
  const there = new Map<string, Came>();
  const asked: string[] = [];
  const place: ListPlace = {
    own: () => Promise.resolve(own),
    shelf: {
      kept: () =>
        state.cannotRead ? Promise.reject(new Error('No store')) : Promise.resolve(state.kept),
      keep: (next) => {
        state.kept = next;
        return Promise.resolve();
      },
      looked: () => Promise.resolve(state.looked),
      setLooked: (at) => {
        state.looked = at;
        return Promise.resolve();
      },
    },
    ask: (url) => {
      asked.push(url.slice(HOME.length + 1));
      return Promise.resolve(there.get(url) ?? 'missing');
    },
    fingerprint: (bytes) => Promise.resolve(fingerprint(bytes)),
    now: () => state.clock,
    home: HOME,
  };
  return {
    place,
    state,
    asked,
    /** Puts a list on the branch, with the line that names it. */
    publish(text: string, line = stampFor(text)) {
      there.set(`${HOME}/${STAMP_NAME}`, bytesOf(line));
      there.set(`${HOME}/${LIST_NAME}`, bytesOf(text));
    },
    put(name: string, what: Came) {
      there.set(`${HOME}/${name}`, what);
    },
    pass(ms: number) {
      state.clock += ms;
    },
  };
}
const HOUR = 60 * 60 * 1000;

describe('the list the app uses', () => {
  it('is the one it was built with while nothing newer is kept', async () => {
    const { place } = world();
    expect(await listNow(place)).toEqual({ text: OWN, facts: factsOf(OWN), isFetched: false });
  });
  it('is a kept one that is newer', async () => {
    const { place } = world({ kept: { text: NEWER, keptAt: 1 } });
    expect(await listNow(place)).toEqual({ text: NEWER, facts: factsOf(NEWER), isFetched: true });
  });
  it.each([
    ['is older than the app', list('2026-12-01')],
    ['is of the same moment as the app’s', list('2027-01-01', 21)],
    ['is no list', NEWER.slice(0, 400)],
    ['has lost more than a tenth of the pieces', list('2027-01-08', 16)],
    [
      'says of a piece what the app cannot put into words',
      NEWER.replace('\t104\t0', '\t104\tnc4.0'),
    ],
  ])('is not a kept one that %s, and that one is put away', async (_what, text) => {
    const { place, state } = world({ kept: { text, keptAt: 1 } });
    expect((await listNow(place)).text).toBe(OWN);
    expect(state.kept).toBeNull();
  });
  it('is the one it was built with where the store cannot be read', async () => {
    const { place, state } = world({ kept: { text: NEWER, keptAt: 1 } });
    state.cannotRead = true;
    expect(await listNow(place)).toEqual({ text: OWN, facts: factsOf(OWN), isFetched: false });
  });
});

describe('looking for a newer list, unasked', () => {
  it('asks nobody within a day of the last look, and asks after that', async () => {
    const { place, asked, state, pass } = world({ looked: Date.UTC(2027, 0, 10, 11) });
    expect(await lookForNewer(place, false)).toBeNull();
    pass(22 * HOUR);
    expect(await lookForNewer(place, false)).toBeNull();
    expect(asked).toEqual([]);
    pass(HOUR);
    expect(await lookForNewer(place, false)).toEqual({ found: 'nothing', list: factsOf(OWN) });
    expect(asked).toEqual([STAMP_NAME]);
    expect(state.looked).toBe(state.clock);
  });
  it('asks where it has never looked', async () => {
    const { place, asked } = world();
    await lookForNewer(place, false);
    expect(asked).toEqual([STAMP_NAME]);
  });
  it('asks where the last look lies in the future: a clock was set back', async () => {
    const { place, asked } = world({ looked: Date.UTC(2027, 5, 1) });
    await lookForNewer(place, false);
    expect(asked).toEqual([STAMP_NAME]);
  });
  it('is not held back when somebody asks', async () => {
    const { place, asked } = world({ looked: Date.UTC(2027, 0, 10, 11, 59) });
    expect(await lookForNewer(place, true)).toEqual({ found: 'nothing', list: factsOf(OWN) });
    expect(asked).toEqual([STAMP_NAME]);
  });
});

describe('what a look finds', () => {
  it('is nothing where the place has no list at all, and the list is not asked for', async () => {
    const { place, asked, state } = world();
    expect(await lookForNewer(place, true)).toEqual({ found: 'nothing', list: factsOf(OWN) });
    expect(asked).toEqual([STAMP_NAME]);
    expect(state.kept).toBeNull();
  });
  it.each([
    ['the very list the app was built with', OWN],
    ['an older one', list('2026-12-01', 30)],
  ])('is nothing where the place has %s, and the list is not fetched', async (_what, text) => {
    const { place, asked, publish, state } = world();
    publish(text);
    expect(await lookForNewer(place, true)).toEqual({ found: 'nothing', list: factsOf(OWN) });
    expect(asked).toEqual([STAMP_NAME]);
    expect(state.kept).toBeNull();
  });
  it('is a newer list: the line is fetched, then the list, and it is kept and used', async () => {
    const { place, asked, publish, state } = world();
    publish(NEWER);
    expect(await lookForNewer(place, false)).toEqual({
      found: 'newer',
      list: factsOf(NEWER),
      added: [{ title: 'Valse', by: 'F. Somebody' }],
    });
    expect(asked).toEqual([STAMP_NAME, LIST_NAME]);
    expect(state.kept).toEqual({ text: NEWER, keptAt: state.clock });
    expect(state.looked).toBe(state.clock);
    expect(await listNow(place)).toEqual({ text: NEWER, facts: factsOf(NEWER), isFetched: true });
  });
  it('is nothing the next time, and the list is not fetched again', async () => {
    const { place, asked, publish, pass } = world();
    publish(NEWER);
    await lookForNewer(place, false);
    expect(await lookForNewer(place, false)).toBeNull();
    expect(await lookForNewer(place, true)).toEqual({ found: 'nothing', list: factsOf(NEWER) });
    pass(LOOKS_EVERY);
    expect(await lookForNewer(place, false)).toEqual({ found: 'nothing', list: factsOf(NEWER) });
    expect(asked).toEqual([STAMP_NAME, LIST_NAME, STAMP_NAME, STAMP_NAME]);
  });
  it('is a still newer list, and what is new is counted from the one that was kept', async () => {
    const { place, publish, state } = world({ kept: { text: NEWER, keptAt: 1 } });
    publish(NEWEST);
    expect(await lookForNewer(place, true)).toEqual({
      found: 'newer',
      list: factsOf(NEWEST),
      added: [{ title: 'Nocturne', by: 'F. Somebody' }],
    });
    expect(state.kept?.text).toBe(NEWEST);
  });
  it('is nothing after the app itself has brought a newer list than the place has, and the kept one is put away', async () => {
    const { place, publish, state } = world({ own: NEWEST, kept: { text: NEWER, keptAt: 1 } });
    publish(NEWER);
    expect(await lookForNewer(place, true)).toEqual({ found: 'nothing', list: factsOf(NEWEST) });
    expect(state.kept).toBeNull();
  });
});

describe('a look that gets no answer', () => {
  it.each(['offline', 'refused'] as const)(
    'says so (%s), and the next opening looks again',
    async (why) => {
      const { place, asked, put, state } = world();
      put(STAMP_NAME, why);
      expect(await lookForNewer(place, false)).toEqual({ found: 'no answer', why });
      expect(state.looked).toBeNull();
      await lookForNewer(place, false);
      expect(asked).toEqual([STAMP_NAME, STAMP_NAME]);
    },
  );
  it('says so where the line came and the list did not, and keeps nothing', async () => {
    const { place, publish, put, state } = world();
    publish(NEWER);
    put(LIST_NAME, 'offline');
    expect(await lookForNewer(place, false)).toEqual({ found: 'no answer', why: 'offline' });
    expect(state.kept).toBeNull();
    expect(state.looked).toBeNull();
  });
});

describe('what is not taken for the list', () => {
  const cut = NEWER.slice(0, NEWER.lastIndexOf('\n@end'));
  const oneLetter = NEWER.replace('Valse', 'Valsa');
  const notUtf8 = (() => {
    const bytes = bytesOf(NEWER);
    bytes[30] = 0xff;
    return bytes;
  })();
  const cases: [what: string, set: (w: ReturnType<typeof world>) => void][] = [
    ['a line that is no such line', (w) => w.publish(NEWER, '<html>Sign in</html>\n')],
    [
      'a line that is not text',
      (w) => (w.publish(NEWER), w.put(STAMP_NAME, new Uint8Array([0xff, 0xfe, 0x00]))),
    ],
    ['a list that was cut short', (w) => (w.publish(NEWER), w.put(LIST_NAME, bytesOf(cut)))],
    [
      'a list of the right length with one letter changed',
      (w) => (w.publish(NEWER), w.put(LIST_NAME, bytesOf(oneLetter))),
    ],
    ['a list that is not text', (w) => (w.publish(NEWER), w.put(LIST_NAME, notUtf8))],
    [
      'a list that is not there though its line is',
      (w) => (w.publish(NEWER), w.put(LIST_NAME, 'missing')),
    ],
    [
      'yesterday’s list under today’s line',
      (w) => (w.publish(NEWER), w.put(LIST_NAME, bytesOf(OWN))),
    ],
    [
      'a text that fits its line and is no list',
      (w) => w.publish(NEWER.replace('\t104\t0', '\t104\tnc4.0')),
    ],
    [
      'a list that fits its line in all but the day',
      (w) => w.publish(NEWER, stampFor(NEWER, { made: '2027-01-09' })),
    ],
    [
      'a list that fits its line in all but the number of pieces',
      (w) => w.publish(NEWER, stampFor(NEWER, { pieces: 99 })),
    ],
    [
      'a list that has lost more than a tenth of the pieces',
      (w) => w.publish(list('2027-01-08', 16)),
    ],
  ];
  it.each(cases)('%s', async (_what, set) => {
    const w = world();
    set(w);
    expect(await lookForNewer(w.place, false)).toEqual({ found: 'no list' });
    expect(w.state.kept).toBeNull();
    expect((await listNow(w.place)).text).toBe(OWN);
    // The next look, unasked, is an hour later: not before, and not a day later.
    const before = w.asked.length;
    w.pass(59 * 60 * 1000);
    expect(await lookForNewer(w.place, false)).toBeNull();
    expect(w.asked).toHaveLength(before);
    w.pass(60 * 1000);
    expect(await lookForNewer(w.place, false)).not.toBeNull();
    expect(w.asked.length).toBeGreaterThan(before);
  });
  it('is a text of another length than the line says, even where its fingerprint would pass', async () => {
    // Two guards, either of which is enough while the other holds. Here the second is made to say yes to everything.
    const w = world();
    w.publish(NEWER);
    const longer = NEWER.replace('Valse', 'Valses');
    expect(whyNotAList(longer)).toBeNull();
    w.put(LIST_NAME, bytesOf(longer));
    w.place.fingerprint = () => Promise.resolve(fingerprint(bytesOf(NEWER)));
    expect(await lookForNewer(w.place, true)).toEqual({ found: 'no list' });
    expect(w.state.kept).toBeNull();
  });
  it('does not put away a good list that is kept', async () => {
    const w = world({ kept: { text: NEWER, keptAt: 1 } });
    w.publish(NEWEST);
    w.put(LIST_NAME, bytesOf(NEWEST.slice(0, 500)));
    expect(await lookForNewer(w.place, true)).toEqual({ found: 'no list' });
    expect(w.state.kept?.text).toBe(NEWER);
  });
});
