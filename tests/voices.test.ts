// The voices that can be chosen from in a dastgah.

import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pieces from '../borrowed/motamedi/pieces.json';
import { instrumentNames } from '../build/instruments';
import { isHis } from '../src/engine/solo/his';
import { solos } from '../src/app/state';
import type { Solo } from '../src/engine/solo/solo';
import { AVAZES, DASTGAHS, daramadOf, SHUR, titleOf, voicesIn } from '../src/features/solo/daramad';
import { placedFrom } from '../src/features/solo/keep';

describe('the voices of a dastgah', () => {
  const all = [...DASTGAHS, ...AVAZES];

  it('begin with the one that was recorded for study', () => {
    for (const one of all) expect(voicesIn(one)[0]).toBe(one);
  });

  it('are copies beside the app where no site lets a page read them', () => {
    const his = all.flatMap(voicesIn).filter(({ from }) => isHis(from));
    expect(his.map(({ from }) => from).sort()).toEqual(
      Object.keys(pieces)
        .map((name) => `motamedi-${name}`)
        .sort(),
    );
    for (const { from } of his) expect(instrumentNames()).toContain(from);
    for (const [name, { bytes }] of Object.entries(pieces))
      expect(statSync(`borrowed/motamedi/${name}.mp3`).size, name).toBe(bytes);
  });

  it('end with what the learner has put there: a stretch of a recording that has a page of its own too', () => {
    const whole: Solo = { title: 'Blue Lamp', added: 1, seconds: 60, file: 'a', phrases: [] };
    const part = (id: string, from: number, by: string, where = SHUR.from) => ({
      id,
      solo: { ...whole, placed: { of: 'a', span: [from, from + 9] as const, in: where, by } },
    });
    const kept = [
      { id: 'a', solo: whole },
      part('late', 30, 'A friend'),
      part('early', 4, ''),
      part('odd', 50, 'Nobody', 'no such dastgah'),
    ];
    solos.value = kept as typeof solos.value;
    const own = voicesIn(SHUR).filter(({ isOwn }) => isOwn);
    expect(own.map(({ from }) => from)).toEqual(['late', 'early']);
    expect(voicesIn(SHUR).slice(-2)).toEqual(own);
    // Where no singer was named, the name of the recording stands on the button.
    expect(own.map(({ by }) => by[0])).toEqual(['A friend', 'Blue Lamp']);
    expect(voicesIn(DASTGAHS[0]!).some(({ isOwn }) => isOwn)).toBe(false);
    expect(placedFrom('a').map(({ id }) => id)).toEqual(['early', 'late', 'odd']);
    // Among others it is called by its dastgah, and by the name that its recording has now.
    solos.value = kept.map(({ id, solo }) => ({
      id,
      solo: id === 'a' ? { ...solo, title: 'Green Lamp' } : solo,
    })) as typeof solos.value;
    expect(titleOf(kept[1]!.solo as Solo)).toEqual(['شور، Green Lamp', 'Shur, Green Lamp']);
    expect(daramadOf(solos.value[0]!)).toBeUndefined();
    solos.value = [];
  });
});
