import { describe, expect, it } from 'vitest';
import { namesOf } from '../src/engine/files/filesong';
import { readSongFile } from '../src/engine/files/read';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { namesOfStaves, ownersIn, type StaffSays } from '../src/engine/score/names';
import { onlyVoices } from '../src/engine/score/sheet';
import { namesIn } from '../src/engine/score/who';
import { wholeOf } from '../src/engine/songs/offer';

// What everybody in a piece is called. Files say it in five languages, in short
// forms and without spaces; the learner reads one plain name for each player.

const names = (...staves: Partial<StaffSays>[]) =>
  namesOfStaves(staves.map((one) => ({ plays: null, ...one })));
const braced = { brace: 0 };

describe('the name of a part', () => {
  it('tells the soloist from the first and the second violins', () => {
    expect(
      names(
        { name: 'ViolinoPrincipale', plays: 'violin' },
        { name: 'violinI', plays: 'violins' },
        { name: 'violinII', plays: 'violins' },
        { name: 'Violoncello', plays: 'cello' },
      ),
    ).toEqual(['Solo violin', 'Violin 1', 'Violin 2', 'Cello']);
  });

  it('is an English one', () => {
    expect(names({ name: 'fagotti', plays: 'bassoon' })).toEqual(['Bassoons']);
    expect(names({ name: 'Singstimme\nVoice', plays: 'choir', isSung: true })).toEqual(['Voice']);
    expect(names({ name: 'Clarinet in C', plays: 'clarinet' })).toEqual(['Clarinet']);
  });

  it('says which hand, and which of two at one piano', () => {
    expect(names({ name: 'upper', ...braced }, { name: 'lower', ...braced })).toEqual([
      'Piano, right hand',
      'Piano, left hand',
    ]);
    const four = names(
      { name: 'primo', ...braced },
      { name: 'primo', ...braced },
      { name: 'secondo', brace: 1 },
      { name: 'secondo', brace: 1 },
    );
    expect(four).toEqual([
      'Piano 1, right hand',
      'Piano 1, left hand',
      'Piano 2, right hand',
      'Piano 2, left hand',
    ]);
  });

  it('is one for all that belongs to one player', () => {
    const four = ['Piano 1, right hand', 'Piano 1, left hand', 'Piano 2, right hand', 'Flute'];
    expect(ownersIn(four, [null, null, null, 'flute'])).toEqual([
      ...['Piano 1', 'Piano 1', 'Piano 2', 'Flute'],
    ]);
    // The lines of a fugue are called after singers, and one plays them all.
    expect(ownersIn(['Soprano', 'Alto', 'Bass'], ['organ', 'organ', 'organ'])).toEqual([
      ...['Organ', 'Organ', 'Organ'],
    ]);
  });

  it('gives the voices of a choir their own', () => {
    const sung = { plays: 'choir', isSung: true } as const;
    const parts = ['S', 'A', 'T', 'B'].map((name) => ({ name, ...sung }));
    expect(names(...parts)).toEqual(['Soprano', 'Alto', 'Tenor', 'Bass']);
    expect(names({ name: 'Voice', ...sung }, { name: 'Voice (verse 2)', ...sung })).toEqual([
      'Voice',
      'Voice, verse 2',
    ]);
  });

  it('says in brackets who plays for an instrument that the app does not have', () => {
    expect(names({ name: 'Mandolin', plays: 'guitar' })).toEqual(['Mandolin (guitar)']);
  });
});

describe('a name once given', () => {
  const DUET = [
    'X:1\nT:A made-up duet\nM:4/4\nL:1/4\n%%score 1 | 2 | {3 4}\nK:C',
    'V:1 name="Voice"\nV:2 name="Voice"\nV:3 name="Piano"\nV:4 clef=bass name="Piano"',
    '[V:1] C D E F | C4 |]\nw: la la la la la',
    '[V:2] c d e f | g4 |]\nw: la la la la la',
    '[V:3] C4 | C4 |]\n[V:4] C,4 | C,4 |]\n',
  ].join('\n');

  it('stays with its player, whichever part is learned and wherever it is kept', async () => {
    const read = await readSongFile(new TextEncoder().encode(DUET));
    if (read.kind !== 'songs') throw new Error('not a song');
    const [song] = read.songs;
    const given = namesOf(song!);
    expect(given).toEqual(['Voice 1', 'Voice 2', 'Piano, right hand', 'Piano, left hand']);
    // The second voice first: as a page of its own, and written down and read again.
    const turned = wholeOf({ ...song!, tune: 1 });
    expect(namesIn(turned)).toEqual([given[1], given[0], given[2], given[3]]);
    expect(namesIn(readAbc(writeSheet(turned).abc))).toEqual(namesIn(turned));
    expect(namesIn(onlyVoices(song!.sheet, [1]))).toEqual(['Voice 2']);
  });
});
