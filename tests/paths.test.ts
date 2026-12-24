import { describe, expect, it } from 'vitest';
import {
  asSpelled,
  foldersWithRecord,
  pathAfterRename,
  tidyPath,
  whyNot,
} from '../src/obsidian/paths';

const about = { present: 'Reprise', hidden: '.obsidian', isThere: false };

describe('the name of the record’s folder', () => {
  it('is brought into the form the vault uses', () => {
    for (const [typed, path] of [
      ['Music/Practice', 'Music/Practice'],
      ['/Music/Practice/', 'Music/Practice'],
      ['Music\\Practice', 'Music/Practice'],
      ['  Music //  Practice  ', 'Music/Practice'],
      ['Music\u00a0notes', 'Music notes'],
      // One letter with its accent beside it is the same letter as the one that carries it.
      ['E\u0301tudes', 'Études'],
      ['   ', ''],
      ['/', ''],
    ] as const)
      expect(tidyPath(typed)).toBe(path);
  });

  it('is refused, with the reason, where it could not work on every device', () => {
    for (const [path, reason] of [
      ['', /Type a name/],
      ['../elsewhere', /without dots/],
      ['Music/./x', /without dots/],
      ['.hidden', /starts with a dot/],
      ['Music/.trash', /starts with a dot/],
      ['.obsidian/plugins', /starts with a dot/],
      ['What?', /cannot hold any of these/],
      ['a:b', /cannot hold any of these/],
      ['Music/ends.', /cannot end with a dot/],
      ['CON', /Windows keeps that name/],
      ['Music/lpt1.old', /Windows keeps that name/],
      ['x'.repeat(200), /too long/],
      ['reprise', /Only capital letters differ/],
      ['Reprise/history', /its own copies/],
      ['reprise/Recordings/mine', /its own copies/],
    ] as const)
      expect(whyNot(path, about), path).toMatch(reason);
    for (const path of ['Music', 'Music/Practice', 'Klavier #1 [neu]', 'Études', 'Reprise/inside'])
      expect(whyNot(path, about), path).toBeNull();
  });

  it('is taken as it is when the folder exists: this device has shown that it can hold it', () => {
    expect(whyNot('What?', { ...about, isThere: true })).toBeNull();
    // These are refused all the same: the record would be hidden, or in its own way.
    expect(whyNot('.git', { ...about, isThere: true })).toMatch(/dot/);
    expect(whyNot('Reprise/backups', { ...about, isThere: true })).toMatch(/own copies/);
  });

  it('is spelled as the vault spells it, part by part', () => {
    const folders = ['Music', 'Music/Practice', 'notes', 'Notes'];
    expect(asSpelled('music/practice', folders)).toBe('Music/Practice');
    expect(asSpelled('music/New one', folders)).toBe('Music/New one');
    // Where a device tells capitals apart, the folder that was typed exactly is meant.
    expect(asSpelled('Notes/x', folders)).toBe('Notes/x');
    expect(asSpelled('Elsewhere', folders)).toBe('Elsewhere');
  });

  it('follows the folder, and any folder it lies in, to a new name', () => {
    expect(pathAfterRename('Reprise', 'Reprise', 'Practice')).toBe('Practice');
    expect(pathAfterRename('Music/Reprise', 'Music', 'Old/Music')).toBe('Old/Music/Reprise');
    expect(pathAfterRename('Music/Reprise', 'Music/Rep', 'x')).toBeNull();
    expect(pathAfterRename('Reprise', 'Reprise/history', 'Reprise/past')).toBeNull();
    expect(pathAfterRename('Reprise', 'Diary.md', 'Reprise.md')).toBeNull();
  });

  it('is found again by the record in it, the newest first, and never among what was set aside', () => {
    expect(
      foldersWithRecord([
        { path: 'Old/reprise-record.json', written: 1 },
        { path: 'Music/New/reprise-record.json', written: 9 },
        { path: 'Music/New/set-aside/2026-12-01-101010/reprise-record.json', written: 10 },
        { path: 'reprise-record.json', written: 11 },
        { path: 'Old/my-reprise-record.json', written: 12 },
      ]),
    ).toEqual(['Music/New', 'Old']);
  });
});
