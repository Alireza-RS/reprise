// A pretend record player for the tests: an invented record reaches the app's
// listening code through its microphone, much faster than it would sound. So a
// whole side goes by in a few seconds. (That the microphone itself works is
// tested in real time, with the room of room.ts.)

import type { Page } from '@playwright/test';
import type { Sound } from '../src/engine/listen/sound';
import type { Listening } from '../src/engine/listen/verdicts';
import { dice } from '../src/engine/random';
import { madeUp, record, through, type Made } from '../tests/helpers/records';
import { DATABASE } from './helpers';

export const PRESSED = 22_050;

/** The hiss of a groove with no music in it, heard across the room. */
export function groove(seconds: number, seed = 1): Float32Array {
  const roll = dice(seed);
  const hiss = Float32Array.from({ length: seconds * PRESSED }, () => 0.004 * (roll() * 2 - 1));
  return through('room', hiss, PRESSED, roll);
}

/** An invented song as it is heard across the room. */
export const pressed = (seed: number, seconds: number, told: Partial<Made> = {}) =>
  record(madeUp(seed, { through: 'room', ...told }), seconds, PRESSED, seed);

/** One piece of sound after another. */
export function joined(pieces: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/** The samples as text, sixteen bits each. */
export const asText = (sound: Float32Array): string =>
  Buffer.from(Int16Array.from(sound, (x) => 32_767 * Math.max(-1, Math.min(1, x))).buffer).toString(
    'base64',
  );

/** Puts the player into the page before the app starts. Until something plays, the microphone hears nothing. */
export async function installPlayer(
  page: Page,
  when: 'next load' | 'now' = 'next load',
): Promise<void> {
  if (when === 'now') await page.evaluate(buildPlayer);
  else await page.addInitScript(buildPlayer);
}

/** Runs in the page. */
function buildPlayer(): void {
  const Real = window.AudioWorkletNode;
  const nodes: AudioWorkletNode[] = [];
  window.AudioWorkletNode = class extends Real {
    constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
      super(...args);
      if (args[1] === 'capture') nodes.push(this);
    }
  };
  navigator.mediaDevices.getUserMedia = async () =>
    new AudioContext().createMediaStreamDestination().stream;
  const w = window as unknown as Record<string, unknown>;
  let hold: { node: AudioWorkletNode; hear: (event: MessageEvent) => void; at: number } | null;
  // The needle is lowered. While the record is made ready, which takes a slow machine some
  // seconds, the app hears nothing at all: otherwise it would take that time for silence on it.
  w.__hold = async () => {
    for (let tries = 0; ; tries += 1) {
      const node = nodes.at(-1);
      const hear = node?.port.onmessage;
      if (node && hear) {
        hold = { node, hear, at: node.context.currentTime };
        node.port.onmessage = null;
        return;
      }
      if (tries >= 100) throw new Error('The microphone is not on.');
      await new Promise((next) => setTimeout(next, 50));
    }
  };
  w.__play = async (text: string, rate: number) => {
    const { node, hear, at: begun } = hold!;
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer);
    const mine = node.context.sampleRate;
    const seconds = samples.length / rate;
    const offline = new OfflineAudioContext(1, Math.floor(seconds * mine), mine);
    const buffer = offline.createBuffer(1, samples.length, rate);
    const channel = buffer.getChannelData(0);
    samples.forEach((sample, i) => (channel[i] = sample / 32_768));
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    const sound = (await offline.startRendering()).getChannelData(0);
    for (let from = 0; from + 512 <= sound.length; from += 512) {
      const data = { samples: sound.slice(from, from + 512), time: begun + (from + 512) / mine };
      hear.call(node.port, new MessageEvent('message', { data }));
      // Every second or so of sound the page gets to draw itself.
      if ((from / 512) % 96 === 95) await new Promise((next) => setTimeout(next));
    }
    node.port.onmessage = hear;
  };
}

/** Plays it into the microphone, as fast as the app can listen. */
export async function play(page: Page, sound: Float32Array): Promise<void> {
  await page.evaluate(() => (window as unknown as { __hold: () => Promise<void> }).__hold());
  await page.evaluate(
    ([text, rate]) =>
      (window as unknown as { __play: (text: string, rate: number) => Promise<void> }).__play(
        text,
        rate,
      ),
    [asText(sound), PRESSED] as const,
  );
}

/** The same sound as a file, the kind that every device can read. With several channels their samples come in turn. */
export function wavOf(sound: Float32Array, rate = PRESSED, channels = 1): Buffer {
  const data = Buffer.from(asText(sound), 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // plain samples
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(2 * channels * rate, 28);
  head.writeUInt16LE(2 * channels, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

/** Songs of an invented record, as the list of a private pack has them. */
export const shelved = (label: string, titles: readonly string[], record = 1, side = 'A') =>
  titles.map((title, i) => ({
    kind: 'vinyl',
    id: `${record}${side}${i + 1}`,
    data: {
      record,
      side,
      track: i + 1,
      title,
      writers: 'Nobody',
      artist: 'The Lamps',
      label,
      dagger: false,
      recordTitle: `Pretend Record ${record}`,
    },
  }));

/** The openings that are kept as sound, from the browser's storage. */
export const clips = (page: Page, database = DATABASE) =>
  page.evaluate(
    (name) =>
      new Promise<{ key: string; bytes: number }[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('blobs').objectStore('blobs').getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            open.result.close();
            resolve(
              (all.result as { kind: string; blob: Blob; meta: { key: string } }[])
                .filter((record) => record.kind === 'opening')
                .map(({ blob, meta }) => ({ key: meta.key, bytes: blob.size })),
            );
          };
        };
      }),
    database,
  );

/** What was measured of a song about which nothing is out of the ordinary. */
const PLAIN: Sound = {
  seconds: 15,
  tempo: { bpm: 110, plain: 0.4 },
  starts: 4,
  between: null,
  brightness: 900,
  range: 8,
  key: null,
};

/** A song that the app has listened along with, as it stands in the record. */
export const heardSong = (key: string, opening: Partial<Sound>, told: Partial<Listening> = {}) => ({
  kind: 'verdict',
  id: key,
  data: {
    key,
    title: `Pretend song ${key}`,
    artist: 'The Lamps',
    source: 'vinyl',
    listenings: [
      {
        at: 1,
        gut: null,
        final: null,
        instruments: [],
        note: '',
        heard: { by: 'mic', opening: { ...PLAIN, ...opening }, whole: null },
        ...told,
      },
    ],
  },
});

/** Puts openings into the browser's storage as if they had been kept earlier. A page that is opened after it finds them. */
export async function withClips(
  page: Page,
  clips: readonly { key: string; sound: Float32Array }[],
  database = DATABASE,
): Promise<void> {
  await page.evaluate(
    ({ list, name }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction('blobs', 'readwrite');
          for (const { key, wav } of list) {
            const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0));
            const mime = 'audio/wav';
            const meta = { key, title: `Pretend song ${key}`, artist: 'The Lamps' };
            const blob = new Blob([bytes], { type: mime });
            work
              .objectStore('blobs')
              .put({ id: `kept-${key}`, kind: 'opening', createdAt: Date.now(), mime, blob, meta });
          }
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    {
      list: clips.map(({ key, sound }) => ({ key, wav: wavOf(sound).toString('base64') })),
      name: database,
    },
  );
}
