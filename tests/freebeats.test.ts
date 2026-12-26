// Asking Openverse for beats, and reading what it answers. Every answer here is made up.

import { describe, expect, it } from 'vitest';
import {
  IN_ONE_ANSWER,
  kindOfSound,
  plainTerms,
  questionFor,
  readAnswer,
  sameSearchThere,
  siteName,
  sourceOf,
  tidalSearch,
} from '../src/engine/flow/freebeats';

const one = (more: Record<string, unknown> = {}) => ({
  id: 'a1',
  title: ' Slow hands ',
  url: 'https://files.example/slow-hands.mp3',
  creator: 'Nobody Inparticular',
  source: 'jamendo',
  provider: 'jamendo',
  foreign_landing_url: 'https://music.example/track/1',
  duration: 187_500,
  filesize: 4_500_000,
  filetype: 'MP3',
  license: 'BY-NC-SA',
  license_url: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
  ...more,
});

describe('a search for free beats', () => {
  it('asks for music and single sounds that fit the words, twenty at a time', () => {
    const url = new URL(questionFor('  boom   bap ', 2));
    expect(url.origin + url.pathname).toBe('https://api.openverse.org/v1/audio/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'boom bap',
      category: 'music,sound_effect',
      page_size: String(IN_ONE_ANSWER),
      page: '2',
    });
  });

  it('reads the pieces of an answer: their names, makers, sites, lengths in seconds and terms', () => {
    const { all, pages, found } = readAnswer({
      result_count: 43,
      page_count: 3,
      results: [one()],
    });
    expect([all, pages]).toEqual([43, 3]);
    expect(found).toEqual([
      {
        id: 'a1',
        title: 'Slow hands',
        by: 'Nobody Inparticular',
        from: 'jamendo',
        page: 'https://music.example/track/1',
        file: 'https://files.example/slow-hands.mp3',
        seconds: 187.5,
        bytes: 4_500_000,
        kind: 'mp3',
        terms: 'by-nc-sa',
        termsAt: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
      },
    ]);
    expect(sourceOf(found[0]!)).toEqual({
      by: 'Nobody Inparticular',
      from: 'jamendo',
      page: 'https://music.example/track/1',
      terms: 'by-nc-sa',
      termsAt: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
    });
  });

  it('leaves out what cannot be fetched, and trusts nothing to be there', () => {
    const { found } = readAnswer({
      results: [
        null,
        'words',
        one({ id: '' }),
        one({ id: 'b', url: 'http://files.example/plain.mp3' }),
        one({ id: 'c', url: 'javascript:alert(1)' }),
        one({
          id: 'd',
          title: '',
          creator: null,
          duration: null,
          filesize: 'large',
          filetype: undefined,
          foreign_landing_url: 'javascript:alert(1)',
          license_url: 7,
          source: '',
          provider: 'freesound',
        }),
      ],
    });
    expect(found).toEqual([
      {
        id: 'd',
        title: 'Untitled',
        by: '',
        from: 'freesound',
        page: '',
        file: 'https://files.example/slow-hands.mp3',
        seconds: null,
        bytes: null,
        kind: '',
        terms: 'by-nc-sa',
        termsAt: '',
      },
    ]);
    for (const nothing of [null, 'no', 7, [], {}, { results: 'none' }])
      expect(readAnswer(nothing)).toEqual({ all: 0, pages: 1, found: [] });
  });

  it('says in plain words what the maker of a beat allows', () => {
    expect(plainTerms('cc0')).toMatch(/given it away/);
    expect(plainTerms('pdm')).toMatch(/free for anything/);
    expect(plainTerms('by')).toBe(
      'It is free to use. If you publish something made with it, name its maker.',
    );
    expect(plainTerms('by-sa')).toMatch(/name its maker and share it on the same terms\.$/);
    expect(plainTerms('by-nc')).toMatch(/name its maker and take no money for it\.$/);
    expect(plainTerms('by-nc-sa')).toMatch(
      /name its maker, take no money for it and share it on the same terms\.$/,
    );
    expect(plainTerms('by-nd')).toMatch(/only as it is, with its maker named\. What is made/);
    expect(plainTerms('by-nc-nd')).toMatch(/with its maker named, and not for money\./);
    expect(plainTerms('sampling+')).toMatch(/terms of its own/);
  });

  it('names the sites, and leads to the same search elsewhere', () => {
    expect(
      ['jamendo', 'freesound', 'wikimedia_audio', 'ccmixter', 'some_site', ''].map(siteName),
    ).toEqual([
      'Jamendo',
      'Freesound',
      'Wikimedia Commons',
      'ccMixter',
      'Some site',
      'its own site',
    ]);
    expect(sameSearchThere(' boom bap ')).toBe('https://openverse.org/search/audio?q=boom%20bap');
    expect(tidalSearch('slow hands')).toBe(
      'https://tidal.com/search?q=slow%20hands%20instrumental',
    );
    expect(tidalSearch('Slow Hands Instrumental')).toBe(
      'https://tidal.com/search?q=Slow%20Hands%20Instrumental',
    );
    expect(['mp3', 'ogg', 'wav', 'm4a', 'flac', 'xyz'].map(kindOfSound)).toEqual([
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
      'audio/mp4',
      'audio/flac',
      '',
    ]);
  });
});
