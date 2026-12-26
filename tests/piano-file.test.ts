import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAIN_BUDGET, overBudget } from '../build/budget';
import { addressesOf, fingerprintOf, PIANO_FILE, pianoFacts } from '../build/piano';
import { pianoFrom, type PianoFacts, type Shelf } from '../src/obsidian/pianofile';

const PATH = '.obsidian/plugins/reprise/piano.mp3';
const bytes = (...numbers: number[]) => new Uint8Array(numbers).buffer as ArrayBuffer;
const same = (a: ArrayBuffer, b: ArrayBuffer) => Buffer.from(a).equals(Buffer.from(b));

/** A made-up piano of forty bytes, another of the same length, and a page that is no piano at all. */
const THE_ONE = bytes(...Array.from({ length: 40 }, (_, i) => (i * 7) % 256));
const ANOTHER = bytes(...Array.from({ length: 40 }, (_, i) => (i * 7 + (i === 20 ? 1 : 0)) % 256));
const A_PAGE = bytes(60, 104, 116, 109, 108, 62);
const [PINNED, NEWEST] = [
  'https://kept.example/at-the-build/piano.mp3',
  'https://kept.example/main/piano.mp3',
];
const FACTS: PianoFacts = { ...fingerprintOf(new Uint8Array(THE_ONE)), from: [PINNED, NEWEST] };

/** The folder beside the plugin, a web that answers as the test says, and what was said to the learner. */
function place(kept?: ArrayBuffer, facts = FACTS) {
  const files = new Map<string, ArrayBuffer>(kept ? [[PATH, kept]] : []);
  const shelf: Shelf & { isReadOnly: boolean; isBroken: boolean } = {
    isReadOnly: false,
    isBroken: false,
    async exists(path) {
      if (this.isBroken) throw new Error('EIO');
      return files.has(path);
    },
    async readBinary(path) {
      const file = files.get(path);
      if (!file) throw new Error(`ENOENT: no such file '${path}'`);
      return file.slice(0);
    },
    async writeBinary(path, data) {
      if (this.isReadOnly) throw new Error('EROFS');
      files.set(path, data);
    },
  };
  const asked: string[] = [];
  const said: string[] = [];
  const web = { answer: (_url: string): ArrayBuffer | number | 'silence' => 404 };
  const piano = pianoFrom({
    files: shelf,
    path: PATH,
    facts,
    ask: async (url) => {
      asked.push(url);
      const it = web.answer(url);
      if (it === 'silence') throw new Error('No answer');
      // (What comes with "not found" is a few words that say so.)
      return typeof it === 'number' ? bytes(78, 111, 116, 32, 102, 111, 117, 110, 100) : it;
    },
    say: (what) => said.push(what),
  });
  return { piano, files, shelf, asked, said, web };
}

describe('the piano’s file beside the plugin', () => {
  it('is read from there, and no site is asked', async () => {
    for (const mayAsk of [false, true]) {
      const { piano, asked, said } = place(THE_ONE);
      expect(same(await piano(mayAsk), THE_ONE)).toBe(true);
      expect(asked).toEqual([]);
      expect(said).toEqual([]);
    }
  });

  it('is not asked of any site before a note is wanted', async () => {
    const { piano, asked, said, files, web } = place();
    web.answer = () => THE_ONE;
    await expect(piano(false)).rejects.toThrow('not beside the plugin');
    expect(asked).toEqual([]);
    expect(said).toEqual([]);
    expect(files.size).toBe(0);
  });

  it('is fetched where it is missing: first at the state the plugin was built from, then at the newest, and kept', async () => {
    const { piano, asked, said, files, web } = place();
    web.answer = (url) => (url === NEWEST ? THE_ONE : 404);
    expect(same(await piano(true), THE_ONE)).toBe(true);
    expect(asked).toEqual([PINNED, NEWEST]);
    expect(said).toEqual(['fetched']);
    expect(same(files.get(PATH)!, THE_ONE)).toBe(true);
    // From then on it is there.
    expect(same(await piano(false), THE_ONE)).toBe(true);
    expect(asked).toHaveLength(2);
    expect(said).toEqual(['fetched']);
  });

  it('is not played from when it is another: shorter, longer, or of the same length with one note changed', async () => {
    for (const other of [
      THE_ONE.slice(0, 39),
      bytes(...new Uint8Array(THE_ONE), 0),
      ANOTHER,
      bytes(),
    ]) {
      const { piano, asked, files } = place(other);
      await expect(piano(false)).rejects.toThrow();
      expect(asked).toEqual([]);
      // Nothing is taken away either: only the file itself takes its place.
      expect(same(files.get(PATH)!, other)).toBe(true);
    }
    const { piano, asked, said, files, web } = place(ANOTHER);
    web.answer = (url) => (url === PINNED ? THE_ONE : 404);
    expect(same(await piano(true), THE_ONE)).toBe(true);
    expect(asked).toEqual([PINNED]);
    expect(said).toEqual(['fetched']);
    expect(same(files.get(PATH)!, THE_ONE)).toBe(true);
  });

  it('is not taken from a site that sends something else, and that is said once', async () => {
    const { piano, asked, said, files, web } = place();
    // A page that asks to sign in to a network, with the word that all is well.
    web.answer = () => A_PAGE;
    await expect(piano(true)).rejects.toThrow('could not be fetched');
    web.answer = () => 'silence';
    await expect(piano(true)).rejects.toThrow('could not be fetched');
    web.answer = () => 500;
    await expect(piano(true)).rejects.toThrow('could not be fetched');
    // Each time every place was asked again: a moment later the answer may be another.
    expect(asked).toEqual([PINNED, NEWEST, PINNED, NEWEST, PINNED, NEWEST]);
    expect(said).toEqual(['missing']);
    expect(files.size).toBe(0);
    web.answer = () => THE_ONE;
    expect(same(await piano(true), THE_ONE)).toBe(true);
    expect(said).toEqual(['missing', 'fetched']);
  });

  it('is not fetched twice from a place that keeps another piano: that is a lot to fetch for nothing', async () => {
    const { piano, asked, files, web } = place();
    web.answer = (url) => (url === PINNED ? 404 : ANOTHER);
    await expect(piano(true)).rejects.toThrow('could not be fetched');
    await expect(piano(true)).rejects.toThrow('could not be fetched');
    expect(asked).toEqual([PINNED, NEWEST, PINNED]);
    expect(files.size).toBe(0);
    // The place that had nothing is asked again, and may have it by now.
    web.answer = (url) => (url === PINNED ? THE_ONE : ANOTHER);
    expect(same(await piano(true), THE_ONE)).toBe(true);
    expect(asked).toEqual([PINNED, NEWEST, PINNED, PINNED]);
  });

  it('serves for once where it cannot be kept, and nobody is told that it was', async () => {
    const { piano, said, files, shelf, web } = place();
    shelf.isReadOnly = true;
    web.answer = () => THE_ONE;
    expect(same(await piano(true), THE_ONE)).toBe(true);
    expect(said).toEqual([]);
    expect(files.size).toBe(0);
  });

  it('is fetched where the folder cannot be read, and cannot be had where nobody keeps it', async () => {
    const broken = place(THE_ONE);
    broken.shelf.isBroken = true;
    broken.web.answer = () => THE_ONE;
    expect(same(await broken.piano(true), THE_ONE)).toBe(true);
    expect(broken.asked).toEqual([PINNED]);

    const nowhere = place(undefined, { ...FACTS, from: [] });
    await expect(nowhere.piano(true)).rejects.toThrow('could not be fetched');
    expect(nowhere.asked).toEqual([]);
    expect(nowhere.said).toEqual(['missing']);
  });

  it('is known to the plugin by the fingerprint that the build takes of the real file', async () => {
    const real = readFileSync(PIANO_FILE);
    const facts = pianoFacts();
    expect(facts.bytes).toBe(real.byteLength);
    expect(facts.sha256).toMatch(/^[0-9a-f]{64}$/);
    const { piano, asked } = place(new Uint8Array(real).buffer as ArrayBuffer, facts);
    expect((await piano(false)).byteLength).toBe(real.byteLength);
    expect(asked).toEqual([]);
    // It is asked for where the code of this copy is kept, as it lies in the repository.
    expect(facts.from.length).toBeGreaterThan(0);
    for (const address of facts.from)
      expect(address).toMatch(
        /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/([0-9a-f]{40}|main)\/borrowed\/piano\/piano\.mp3$/,
      );
    expect(facts.from.at(-1)).toMatch(/\/main\/borrowed\/piano\/piano\.mp3$/);
  });
});

describe('where the piano’s file can be fetched', () => {
  const HOME = 'https://github.com/somebody/their-copy';
  const COMMIT = '0123456789abcdef0123456789abcdef01234567';

  it('is the state the plugin was built from, then the newest', () => {
    expect(addressesOf(HOME, COMMIT)).toEqual([
      `https://raw.githubusercontent.com/somebody/their-copy/${COMMIT}/borrowed/piano/piano.mp3`,
      'https://raw.githubusercontent.com/somebody/their-copy/main/borrowed/piano/piano.mp3',
    ]);
  });

  it('is only the newest state for a copy that was built without its history', () => {
    for (const none of ['', 'HEAD', 'main', COMMIT.slice(0, 7), `${COMMIT}\n`, `../${COMMIT}`])
      expect(addressesOf(HOME, none)).toEqual([
        'https://raw.githubusercontent.com/somebody/their-copy/main/borrowed/piano/piano.mp3',
      ]);
  });

  it('is nowhere when the code is kept at a place that hands out no single files', () => {
    expect(addressesOf('https://example.org/their-copy', COMMIT)).toEqual([]);
    expect(addressesOf('', COMMIT)).toEqual([]);
  });
});

describe('how much the plugin’s file of code may weigh', () => {
  it('is well under what Obsidian’s own sync carries', () => {
    expect(MAIN_BUDGET).toBeLessThanOrEqual(4_500_000);
    expect(overBudget(MAIN_BUDGET)).toBeNull();
    expect(overBudget(3_302_467)).toBeNull();
  });

  it('is refused when it is more, with the weight and the way out', () => {
    // What it weighed with the piano inside.
    const why = overBudget(5_066_700)!;
    expect(why).toContain('5.07 MB');
    expect(why).toContain('4.50 MB');
    expect(why).toContain('a file beside it');
    expect(overBudget(MAIN_BUDGET + 1)).not.toBeNull();
    expect(overBudget(1000, 999)).toContain('0.00 MB');
  });
});
