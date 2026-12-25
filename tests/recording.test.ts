// What stands around the listening: the name of a recording, whether a song of
// that name is there already, and who does the work.

import { describe, expect, it, vi } from 'vitest';
import { CalledOff, theEars } from '../src/audio/ears';
import { isRecording, readSongFile } from '../src/engine/files/read';
import { called, searched } from '../src/engine/songs/pieces';
import { takeDown } from '../src/engine/transcribe/whole';
import { hitsCalled, theBook } from '../src/features/charts/book';
import { nameOfFile } from '../src/features/recording/take';
import { listenTo, played } from './helpers/recordings';

describe('the name of a recording', () => {
  it('is what stands in the name of its file, without number and ending', () => {
    for (const [file, name] of [
      ['Morning Song.mp3', 'Morning Song'],
      ['03 - Morning Song.flac', 'Morning Song'],
      ['12. Morning Song.wav', 'Morning Song'],
      ['07_morning_song.m4a', 'Morning song'],
      ['99 Balloons Later.mp3', 'Balloons Later'],
      ['1234.mp3', '1234'],
    ] as const)
      expect(nameOfFile(file), file).toBe(name);
  });
});

describe('a song of the same name', () => {
  const song = (title: string, by: string, worth = 0) => searched({ title, by }, '', worth);
  const all = [
    song('Morning Song', 'The Examples', 5),
    song('Morning Song', 'Jo Nobody'),
    song('Morning Song for Two', 'The Examples', 9),
    song('Evening (Come Home)', 'The Examples'),
    song('Rain', 'Morning Song'),
  ];
  const names = (name: string) => called(all, name).map(({ title, by }) => `${title}, ${by}`);

  it('is found by its whole name and by nothing less', () => {
    expect(names('morning song')).toEqual([
      'Morning Song, The Examples',
      'Morning Song, Jo Nobody',
    ]);
    expect(names('Morning')).toEqual([]);
    expect(names('Songs')).toEqual([]);
    expect(names('')).toEqual([]);
    expect(names('01')).toEqual([]);
  });

  it('is found when the name says more: who it is by, and what stands in brackets', () => {
    expect(names('The Examples - Morning Song (Remastered 2009)')).toEqual([
      'Morning Song, The Examples',
      'Morning Song, Jo Nobody',
    ]);
    // Whoever is named comes first, even if the other one is better known.
    expect(names('Jo Nobody - Morning Song [Live]')[0]).toBe('Morning Song, Jo Nobody');
    expect(names('Evening')).toEqual(['Evening (Come Home), The Examples']);
    expect(names('Come Home')).toEqual(['Evening (Come Home), The Examples']);
  });

  it('is found among the hits', async () => {
    const some = (await theBook()).filter((_, i) => i % 60 === 0);
    expect(some.length).toBeGreaterThan(10);
    const faults: string[] = [];
    for (const entry of some) {
      const found = await hitsCalled(`04 ${entry.by} - ${entry.title} (Remastered)`);
      if (found[0]?.id !== entry.id) faults.push(`${entry.title}: ${found[0]?.title}`);
    }
    expect(faults).toEqual([]);
    expect(await hitsCalled('no song is called like this')).toEqual([]);
  });
});

describe('a file that is a recording', () => {
  const bytes = (...parts: (string | number[])[]) =>
    Uint8Array.from(
      parts.flatMap((part) =>
        typeof part === 'string' ? [...part].map((letter) => letter.charCodeAt(0)) : part,
      ),
    );
  const rest = Array.from({ length: 80 }, () => 0);

  it('is known by its first letters', () => {
    const sounds = {
      'mp3 with a label': bytes('ID3', [4, 0], rest),
      'mp3 without': bytes([0xff, 0xfb, 0x90, 0x64], rest),
      ogg: bytes('OggS', rest),
      flac: bytes('fLaC', rest),
      wav: bytes('RIFF', [1, 2, 3, 4], 'WAVEfmt ', rest),
      aiff: bytes('FORM', [0, 0, 1, 2], 'AIFF', rest),
      'm4a and mp4': bytes([0, 0, 0, 32], 'ftypM4A ', rest),
      webm: bytes([0x1a, 0x45, 0xdf, 0xa3], rest),
    };
    for (const [kind, data] of Object.entries(sounds)) expect(isRecording(data), kind).toBe(true);
    const others = {
      'a photo of a phone': bytes([0, 0, 0, 24], 'ftypheic', rest),
      'a picture on the web': bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 ', rest),
      'notes for machines': bytes('MThd', [0, 0, 0, 6], rest),
      'a page of notes': bytes('<?xml version="1.0"?><score-partwise>'),
      text: bytes('X:1\nT:A tune\nK:C\nCDEF|'),
      nothing: bytes(),
    };
    for (const [kind, data] of Object.entries(others)) expect(isRecording(data), kind).toBe(false);
  });

  it('is sent to its own page when it is taken for a page of notes', async () => {
    await expect(readSongFile(bytes('ID3', [4, 0], rest), 'tune.mp3')).rejects.toThrow(
      'Open it on the page “A recording into notes”',
    );
  });
});

describe('those who listen', () => {
  it('are the page itself where a browser has no helpers, and hear the same', async () => {
    // (Node has no workers of the kind a browser has.)
    const ears = await theEars();
    expect(ears.count).toBe(1);
    const { sound } = played('two-hands', { bpm: 150 });
    const { heard } = await takeDown(sound, ears);
    expect(heard).toEqual((await listenTo(sound)).heard);
    expect(heard.tune.length).toBeGreaterThan(8);
  });

  it('can be called off', async () => {
    const ears = await theEars(3);
    const sound = played('two-hands', { bpm: 150 }).sound;
    let done = 0;
    const listening = takeDown(sound, ears, {
      onStretch: () => {
        done += 1;
        if (done === 2) ears.end();
      },
    });
    await expect(listening).rejects.toBeInstanceOf(CalledOff);
    expect(done).toBe(2);
  });

  it('try again after their numbers could not be fetched', async () => {
    const numbers = '../borrowed/basic-pitch/numbers.f32?packed';
    vi.resetModules();
    vi.doMock(numbers, () => {
      throw new Error('No connection');
    });
    const { theEars: call } = await import('../src/audio/ears');
    await expect(call()).rejects.toThrow();
    vi.doUnmock(numbers);
    const { count } = await call();
    expect(count).toBe(1);
  });
});
