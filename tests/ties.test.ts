import { describe, expect, it } from 'vitest';
import { readMusicXml } from '../src/engine/files/musicxml';
import { parseXml } from '../src/engine/files/xml';
import { sounding, type Sheet } from '../src/engine/score/sheet';
import { TICKS_PER_QUARTER as Q } from '../src/engine/score/ticks';
import { writeSheet } from '../src/engine/score/abc';
import { parseScore } from '../src/engine/score/score';
import { asPlayed } from '../src/features/songs/player';

/**
 * A note such as "C4", a chord such as "C4 E4", or a rest "z", that lasts for so many sixteenths, begins a
 * curve ("(") or ends one (")"). One that lasts for none is a little note.
 */
type Written = [what: string, sixteenths: number, curve?: '(' | ')' | '()'];

const TYPES: Record<number, string> = { 1: '16th', 2: 'eighth', 4: 'quarter', 8: 'half' };

function note([what, long, curve]: Written, voice: number): string {
  const ends = `${long ? `<duration>${long}</duration>` : ''}${curve?.includes(')') ? '<tie type="stop"/>' : ''}${curve?.includes('(') ? '<tie type="start"/>' : ''}<voice>${voice}</voice><type>${TYPES[long || 1]!}</type>`;
  if (what === 'z') return `<note><rest/>${ends}</note>`;
  const heads = what.split(' ').map((one, i) => {
    const pitch = `<pitch><step>${one[0]!}</step><octave>${one[1]!}</octave></pitch>`;
    return `<note>${long ? '' : '<grace/>'}${i ? '<chord/>' : ''}${pitch}${ends}</note>`;
  });
  return heads.join('');
}

/** A page of a piano in 2/4, each bar with what its two voices play. */
function pageOf(bars: readonly [Written[], Written[]][]): Sheet {
  const its = bars.map(
    ([one, two], b) =>
      `<measure number="${b + 1}">${b === 0 ? '<attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}${one.map((n) => note(n, 1)).join('')}<backup><duration>8</duration></backup>${two.map((n) => note(n, 2)).join('')}</measure>`,
  );
  const text = `<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${its.join('')}</part></score-partwise>`;
  return readMusicXml(parseXml(text)).sheet;
}

/** What is struck, and for how many sixteenths it is held. */
const struck = (sheet: Sheet) =>
  sounding(sheet)
    .map(({ midi, start, dur }) => `${midi} at ${(4 * start) / Q} for ${(4 * dur) / Q}`)
    .sort();

describe('a note that is held from one voice into another', () => {
  it('is struck once where it stays below the run in which it was struck', () => {
    const run: Written[] = [
      ['C4', 1, '('],
      ['E4', 1],
      ['G4', 1],
      ['E4', 1],
      ['D4', 4],
    ];
    const sheet = pageOf([
      [
        run,
        [
          ['z', 1],
          ['C4', 2, ')'],
          ['z', 1],
          ['z', 4],
        ],
      ],
    ]);
    // Both voices begin with it, so that the curve can stay in one.
    expect(struck(sheet)).toEqual([
      '60 at 0 for 1',
      '60 at 0 for 3',
      '62 at 4 for 4',
      '64 at 1 for 1',
      '64 at 3 for 1',
      '67 at 2 for 1',
    ]);
    // One key is struck once all the same.
    const { events } = asPlayed(sheet);
    const keys = events.filter(({ midi }) => midi === 60);
    expect(keys).toHaveLength(1);
  });

  it('goes on in its own voice where there is room, also over a bar line', () => {
    const sheet = pageOf([
      [[['E4', 8, '(']], [['C4', 8]]],
      [
        [['z', 8]],
        [
          ['E4', 4, '()'],
          ['E4', 4, ')'],
        ],
      ],
    ]);
    expect(struck(sheet)).toEqual(['60 at 0 for 8', '64 at 0 for 16']);
  });

  it('is struck again where no curve joins the two, or none ends', () => {
    const twice = (curve?: '(') =>
      pageOf([
        [[['E4', 8, ...(curve ? [curve] : [])] as Written], [['z', 8]]],
        [[['z', 8]], [['E4', 8]]],
      ]);
    for (const sheet of [twice(), twice('(')])
      expect(struck(sheet)).toEqual(['64 at 0 for 8', '64 at 8 for 8']);
  });
});

describe('a chord into which its notes are held one after the other', () => {
  /** What is struck in the song that is kept of it. */
  const kept = (sheet: Sheet) =>
    parseScore(writeSheet(sheet).abc)
      .notes.map((n) => `${n.midi} at ${(4 * n.startTick) / Q} for ${(4 * n.durTicks) / Q}`)
      .sort();
  const broken: Written[] = [
    ['C4', 1, '('],
    ['E4', 1, '('],
    ['G4', 2, '('],
  ];

  it('strikes none of them again, also where it stands in another voice', () => {
    const rest: Written = ['z', 4];
    for (const bar of [
      [
        [...broken, ['C4 E4 G4', 4, ')']],
        [rest, rest],
      ],
      [
        [...broken, rest],
        [rest, ['C4 E4 G4', 4, ')']],
      ],
    ] as [Written[], Written[]][]) {
      const sheet = pageOf([bar]);
      expect(struck(sheet)).toEqual(['60 at 0 for 8', '64 at 1 for 7', '67 at 2 for 6']);
      expect(kept(sheet)).toEqual(struck(sheet));
    }
  });

  it('strikes all of them where one of them is not held', () => {
    const sheet = pageOf([[[...broken.slice(0, 2), ['G4', 2], ['C4 E4 G4', 4, ')']], [['z', 8]]]]);
    expect(struck(sheet)).toHaveLength(6);
    expect(kept(sheet)).toEqual(struck(sheet));
  });

  it('strikes a little note that is held into it, and not the note', () => {
    const sheet = pageOf([
      [
        [
          ['z', 4],
          ['C4', 0, '('],
          ['C4', 4, ')'],
        ],
        [['z', 8]],
      ],
    ]);
    const { events } = asPlayed(sheet);
    const [only, ...more] = events.filter(({ midi }) => midi === 60);
    expect(more).toEqual([]);
    expect(only!.at + only!.dur).toBeGreaterThan(0);
  });
});
