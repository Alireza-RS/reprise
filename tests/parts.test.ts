// What the plugin needs and is not code, in files beside it.

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { partFacts, partFiles } from '../build/parts';
import { fingerprintOf } from '../build/piano';
import { TEXTS } from '../src/content/lessons/all';
import {
  openParts,
  part,
  textInHand,
  tidyParts,
  type PartFacts,
  type PartsPlace,
} from '../src/obsidian/parts';

describe('the parts the plugin is built with', () => {
  it('hold the lessons as they are now (if not: npm run lessons)', () => {
    const text = readFileSync(partFiles().lessons!, 'utf8');
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(TEXTS)));
  });

  it('are files of this repository, typefaces and all, called by their names and fingerprints', () => {
    const files = partFiles();
    const facts = partFacts();
    const faces = readFileSync('src/styles/fonts.css', 'utf8').match(/@font-face/g)!;
    expect(Object.values(files).filter((file) => file.endsWith('.woff2'))).toHaveLength(
      faces.length,
    );
    for (const [name, file] of Object.entries(files)) {
      const { bytes, sha256, called, from } = facts[name]!;
      expect({ bytes, sha256 }).toEqual(fingerprintOf(readFileSync(file)));
      expect(called).toMatch(new RegExp(`^${name}-${sha256.slice(0, 8)}\\.\\w+$`));
      expect(from.at(-1)).toBe(`https://raw.githubusercontent.com/Alireza-RS/reprise/main/${file}`);
    }
    expect(Object.keys(facts).filter((name) => facts[name]!.isFirst)).toEqual([
      'lessons',
      'instruments',
    ]);
  });
});

describe('the parts beside the plugin', () => {
  const HOLDS: Record<string, string> = { lessons: '{"a":1}', songs: 'one\ntwo', 'a-face': 'wOF2' };
  const bytes = (text: string) => new TextEncoder().encode(text);
  const facts: Record<string, PartFacts> = Object.fromEntries(
    Object.entries(HOLDS).map(([name, text]) => {
      const print = fingerprintOf(bytes(text));
      const called = `${name}-${print.sha256.slice(0, 8)}.txt`;
      return [name, { ...print, called, isFirst: name === 'lessons', from: [`https://x/${name}`] }];
    }),
  );
  const calledNow = Object.values(facts).map(({ called }) => called);
  const files = new Map<string, string>();
  let asked: string[] = [];
  let read: string[] = [];
  let isConnected = true;
  const place: PartsPlace = {
    folder: 'parts',
    facts,
    files: {
      async readBinary(path) {
        read.push(path);
        if (!files.has(path)) throw new Error('ENOENT');
        return bytes(files.get(path)!).buffer;
      },
      writeBinary: async (path, data) => void files.set(path, new TextDecoder().decode(data)),
      remove: async (path) => void files.delete(path),
    },
    list: async () => [...files.keys()].map((path) => path.replace('parts/', '')),
    async ask(url) {
      asked.push(url);
      if (!isConnected) throw new Error('No answer');
      return bytes(HOLDS[url.replace('https://x/', '')]!).buffer;
    },
    say: () => undefined,
  };
  const textOf = async (name: string) => new TextDecoder().decode(await part(name));

  beforeEach(() => {
    files.clear();
    for (const [name, text] of Object.entries(HOLDS))
      files.set(`parts/${facts[name]!.called}`, text);
    [asked, read, isConnected] = [[], [], true];
  });

  it('are read from there: at first those that no page can do without, the others when they are wanted', async () => {
    await openParts(place);
    expect(textInHand('lessons')).toBe(HOLDS.lessons);
    expect(read).toEqual([`parts/${facts.lessons!.called}`]);
    expect(await textOf('songs')).toBe(HOLDS.songs);
    expect(asked).toEqual([]);
  });

  it('are fetched where only the code has arrived, also those that no page has asked for yet', async () => {
    files.clear();
    await openParts(place);
    expect(textInHand('lessons')).toBe(HOLDS.lessons);
    await tidyParts(place);
    expect(await place.list()).toEqual(expect.arrayContaining(calledNow));
    expect(asked).toHaveLength(3);
    isConnected = false;
    expect(await textOf('a-face')).toBe(HOLDS['a-face']);
  });

  it('keep the app from opening where a text is missing and there is no connection, and it opens once there is', async () => {
    files.clear();
    isConnected = false;
    await expect(openParts(place)).rejects.toThrow();
    isConnected = true;
    await openParts(place);
    expect(textInHand('lessons')).toBe(HOLDS.lessons);
  });

  it('of an older version go once all of today’s are there, and nothing else does', async () => {
    files.set('parts/lessons-0123abcd.txt', 'older');
    files.set('parts/my own notes.txt', 'mine');
    files.delete(`parts/${facts.songs!.called}`);
    await openParts(place);
    isConnected = false;
    await expect(tidyParts(place)).rejects.toThrow();
    expect(files.has('parts/lessons-0123abcd.txt')).toBe(true);
    isConnected = true;
    await tidyParts(place);
    expect((await place.list()).sort()).toEqual([...calledNow, 'my own notes.txt'].sort());
  });
});
