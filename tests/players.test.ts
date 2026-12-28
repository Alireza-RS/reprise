import { describe, expect, it } from 'vitest';
import {
  CHOIR,
  INSTRUMENTS,
  middleOf,
  PERSON,
  playerOf,
  playersOf,
  spanOf,
} from '../src/engine/score/players';
import { PLAYABLE } from '../src/features/instruments/families';
import { gainOf, makeHands } from '../src/features/instruments/hands';

describe('who plays a part', () => {
  it('reads the names that stand at the left of a score, in five languages', () => {
    const named: [string, string | null][] = [
      ['Violino II', 'violin'],
      ['Vl. I', 'violin'],
      ['Bratsche', 'viola'],
      ['Violoncello', 'cello'],
      ['Viola da gamba', 'cello'],
      ['Contrabbasso', 'bass'],
      ['Violone', 'bass'],
      ['Flöte', 'flute'],
      ['Flûte à bec', 'recorder'],
      ['Hautbois', 'oboe'],
      ['Cor anglais', 'oboe'],
      ['Clarinet in B♭', 'clarinet'],
      ['Bass Clarinet', 'clarinet'],
      ['Contrabassoon', 'bassoon'],
      // (There are no recordings of a saxophone. The clarinet is its nearest relative.)
      ['Alto Saxophone', 'clarinet'],
      ['Tromba', 'trumpet'],
      ['Flügelhorn', 'trumpet'],
      ['Trombone', 'trombone'],
      ['Horn in F', 'horn'],
      ['Corno', 'horn'],
      ['Tuba', 'tuba'],
      ['Orgel', 'organ'],
      ['Harfe', 'harp'],
      ['Cembalo', 'harpsichord'],
      ['Guitarra', 'guitar'],
      ['Electric Guitar', 'guitar'],
      ['E-Bass', 'pluckedbass'],
      ['Bass Guitar', 'pluckedbass'],
      ['Vibraphone', 'vibraphone'],
      ['Xylophon', 'xylophone'],
      ['Celesta', 'glockenspiel'],
      ['Timp.', 'kettledrums'],
      ['Pauken in C, G', 'kettledrums'],
      // The piano, what else is beaten, and names that say nothing.
      ['Piano', null],
      ['Klavier', null],
      ['Flügel', null],
      ['Bass Drum', null],
      ['upper', null],
      ['Part 2', null],
      ['', null],
    ];
    for (const [name, plays] of named) expect([name, playerOf({ name })]).toEqual([name, plays]);
  });

  it('gives groups to the size that has their range', () => {
    expect(playerOf({ name: 'Strings' }, 72)).toBe('violin');
    expect(playerOf({ name: 'Strings' }, 60)).toBe('viola');
    expect(playerOf({ name: 'Strings' }, 48)).toBe('cello');
    expect(playerOf({ name: 'Strings' }, 38)).toBe('bass');
    expect(playerOf({ name: 'Bass' }, 50)).toBe('cello');
    expect(playerOf({ name: 'Bass' }, 38)).toBe('bass');
    expect(playerOf({ program: 61 }, 45)).toBe('trombone');
    expect(playerOf({ program: 45 }, 40)).toBe('pluckedbass');
  });

  it('believes the number of a sound before a name, unless it is a piano’s', () => {
    expect(playerOf({ name: 'upper', program: 73 })).toBe('flute');
    expect(playerOf({ name: 'Soprano', program: 71 })).toBe('clarinet');
    expect(playerOf({ program: 33 })).toBe('pluckedbass');
    expect(playerOf({ program: 0 })).toBeNull();
    // Programs write a piano into every file that says nothing else.
    expect(playerOf({ name: 'Violin', program: 0 })).toBe('violin');
    // The lines of a fugue for the keyboard are called so, too.
    expect(playerOf({ name: 'soprano', program: 0 })).toBeNull();
    expect(playerOf({ name: 'bass', program: 0 }, 40)).toBeNull();
  });

  it('gives what one person sings to one, what many sing to the choir, and a sung line by itself to the piano', () => {
    expect(playersOf([{ name: 'Voice' }], [65])).toEqual([null]);
    expect(playersOf([{ name: 'Flute' }], [72])).toEqual(['flute']);
    expect(playersOf([{ name: 'Voice' }, { name: 'Piano' }], [65, 55])).toEqual(['alto', null]);
    expect(playersOf([{ program: PERSON }, { program: 0 }], [72, 55])).toEqual(['soprano', null]);
    expect(playersOf([{ program: CHOIR }, { program: 0 }], [72, 55])).toEqual(['choir', null]);
    // A song that was saved before it was told apart: one line beside a piano is one person's.
    expect(playersOf([{ program: 52 }, { program: 0 }], [40, 55])).toEqual(['basso', null]);
    // Whom a name says, as far as that voice has the notes. Else somebody who has them.
    const beside = (name: string, middle: number) =>
      playersOf([{ name, program: PERSON }, { name: 'Piano' }], [middle, 55])[0];
    expect(['Tenor', 'Altus (tenor)', 'Papageno', 'Mezzo'].map((name) => beside(name, 57))).toEqual(
      [...['tenor', 'tenor', 'baritone', 'alto']],
    );
    expect(beside('Tenor', 84)).toBe('soprano');
    // A "Bass" beside other singers is one of them. Beside a mandolin, or deeper than a man sings, it is not.
    const choir = [{ name: 'Soprano' }, { name: 'Alto' }, { name: 'Tenor' }, { name: 'Bass' }];
    expect(playersOf(choir, [71, 65, 58, 50])).toEqual(['choir', 'choir', 'choir', 'choir']);
    expect(playersOf(choir, [71, 65, 58, 36])[3]).toBe('bass');
    expect(playersOf([{ name: 'Mandolino' }, { name: 'Basso' }], [74, 50])).toEqual([
      'guitar',
      'cello',
    ]);
  });

  it('leaves the second voice on a staff to whoever plays the first', () => {
    const violin = { name: 'Violin', program: 40, staff: 0 };
    const lie = [
      { middle: 74, low: 60, high: 88 },
      { middle: 52, low: 43, high: 62 },
    ];
    expect(playersOf([violin, violin], lie)).toEqual(['violin', 'violin']);
    // On a staff of its own the same line is played by whoever has such low notes.
    expect(playersOf([violin, { ...violin, staff: 1 }], lie)).toEqual(['violin', 'cello']);
  });

  it('finds the middle of a part', () => {
    expect(middleOf([])).toBe(60);
    expect(middleOf([40, 80, 62])).toBe(62);
  });
});

describe('the notes under somebody’s hands', () => {
  const played = () => {
    const log: string[] = [];
    const hands = makeHands((midi, velocity) => {
      if (midi > 100) return null;
      log.push(`on ${midi} ${velocity}`);
      return {
        letGo: () => log.push(`off ${midi}`),
        louder: (times) => log.push(`${midi} x${times.toFixed(1)}`),
      };
    });
    return { log, hands };
  };

  it('a note lasts as long as its key, and a key struck again begins anew', () => {
    const { log, hands } = played();
    hands.press(60, 90);
    hands.press(64);
    expect(hands.keys()).toEqual([60, 64]);
    hands.lift(60);
    expect(hands.keys()).toEqual([64]);
    hands.press(64, 50);
    hands.lift(64);
    hands.lift(64);
    expect(log).toEqual(['on 60 90', 'on 64 80', 'off 60', 'off 64', 'on 64 50', 'off 64']);
  });

  it('the pedal holds what is let go until it comes up, but not a key that is still down', () => {
    const { log, hands } = played();
    hands.pedal(true);
    hands.press(60);
    hands.press(67);
    hands.lift(60);
    expect(hands.keys()).toEqual([60, 67]);
    hands.pedal(false);
    expect(hands.keys()).toEqual([67]);
    hands.lift(67);
    expect(log).toEqual(['on 60 80', 'on 67 80', 'off 60', 'off 67']);
  });

  it('everything can be let go at once, and a key that plays nothing holds nothing', () => {
    const { log, hands } = played();
    hands.press(60);
    hands.press(110);
    hands.pedal(true);
    hands.press(62);
    hands.lift(62);
    hands.letAllGo();
    expect(hands.keys()).toEqual([]);
    hands.lift(60);
    expect(log).toEqual(['on 60 80', 'on 62 80', 'off 60', 'off 62']);
  });

  it('a finger that slides changes the note it holds, and no other', () => {
    const { log, hands } = played();
    hands.press(60);
    hands.slide(60, 1 / 3);
    hands.slide(60, -9);
    hands.slide(62, 1);
    hands.lift(60);
    hands.slide(60, 1);
    expect(log).toEqual(['on 60 80', '60 x2.0', '60 x0.1', 'off 60']);
  });

  it('a harder stroke is louder, within bounds', () => {
    expect(gainOf(80)).toBeCloseTo(0.28, 5);
    expect(gainOf(127)).toBe(0.5);
    expect(gainOf(1)).toBe(0.055);
    expect(gainOf(100)).toBeGreaterThan(gainOf(80));
  });

  it('every instrument can be chosen, each once', () => {
    expect([...PLAYABLE].sort()).toEqual(['piano', ...INSTRUMENTS].sort());
  });
});

describe('an instrument that has not the notes of its part', () => {
  it('leaves it to the size of it that has', () => {
    // Every string of a score typed in as a violin: the bass line is the cello's.
    expect(playerOf({ program: 40 }, { middle: 50, low: 36, high: 62 })).toBe('cello');
    expect(playerOf({ program: 40 }, { middle: 70, low: 55, high: 89 })).toBe('violin');
    // A tone below its lowest string is let pass.
    expect(playerOf({ program: 40 }, { middle: 70, low: 53, high: 89 })).toBe('violin');
    // Horn calls that a file gives to the English horn lie below every oboe.
    expect(playerOf({ program: 69 }, { middle: 58, low: 46, high: 70 })).toBe('bassoon');
    expect(playerOf({ name: 'Bass Clarinet' }, { middle: 48, low: 38, high: 60 })).toBe('bassoon');
    // A double bass that is written where it sounds stays one.
    expect(playerOf({ program: 43 }, { middle: 50, low: 38, high: 67 })).toBe('bass');
    // What is built in one size only is left alone.
    expect(playerOf({ program: 73 }, { middle: 50, low: 40, high: 60 })).toBe('flute');
  });

  it('knows where the notes of a part lie', () => {
    expect(spanOf([60, 72, 48, 64])).toEqual({ middle: 64, low: 48, high: 72 });
    expect(spanOf([])).toEqual({ middle: 60, low: 60, high: 60 });
  });
});
