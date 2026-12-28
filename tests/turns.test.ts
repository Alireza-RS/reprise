// Where words such as "D.C. al Fine" send whoever plays: on a page that is read, in the text that is
// kept of it, and in songs from before the app followed them.

import { describe, expect, it } from 'vitest';
import { readSongFile } from '../src/engine/files/read';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { barsAnew, cutBar, takeBarLine } from '../src/engine/score/edit';
import { orderOf } from '../src/engine/score/repeats';
import { parseScore } from '../src/engine/score/score';
import { barLength, type Sheet } from '../src/engine/score/sheet';
import { readyToAdd, toKeep, usualPick } from '../src/engine/songs/offer';
import { withItsTurns } from '../src/engine/songs/turns';

const Q = 20160;
const bytes = (text: string) => new TextEncoder().encode(text);

async function read(text: string, name: string) {
  const found = await readSongFile(bytes(text), name);
  if (found.kind !== 'songs') throw new Error(found.kind);
  return found.songs[0]!;
}
const typed = (bars: string, head = 'M:4/4') =>
  read(`X:1\nT:Made Up\nL:1/4\n${head}\nK:C\n${bars}\n`, 'made-up.abc');

/** What is played, from which quarter to which. */
function way(sheet: Sheet, order = orderOf(sheet)): string {
  let end = 0;
  const starts = sheet.bars.map((bar) => (end += barLength(bar)) - barLength(bar));
  const out: number[][] = [];
  for (const b of order) {
    const to = starts[b]! + barLength(sheet.bars[b]!);
    if (out.at(-1)?.[1] === starts[b]) out.at(-1)![1] = to;
    else out.push([starts[b]!, to]);
  }
  return out.map((passage) => passage.map((at) => at / Q).join('-')).join(' ');
}

describe('a page that sends whoever plays elsewhere', () => {
  it('begins again and ends at the end, each repeat once', async () => {
    const page = await typed('|:CDEF|1 GGGG:|2 "^Fine"cccc||\nFFFF|"^D.C. al Fine"EEEE|]');
    expect(way(page.sheet)).toBe('0-8 0-4 8-20 0-4 8-12');
  });

  it('goes back to the sign, and from the other sign to the last part', async () => {
    const page = await typed(
      'CDEF|!segno!GGGG|ccc"^To Coda"c|FFFF|"^D.S. al Coda"EEEE||!coda!C4|]',
    );
    expect(way(page.sheet)).toBe('0-20 4-12 20-24');
  });

  it('ends without the upbeat of what comes next, and has a bar line there', async () => {
    const page = await typed('C|DEFG|"^Fine"c2 zG||AAAA|"^D.C."D2 zC|]');
    // (The last note leads up to what comes again, which begins with the same one.)
    expect(way(page.sheet)).toBe('0-16 0-8');
    const dance = await typed('C|DEFG|"^Fine"c3 G||AAAA|"^D.C."D3|]');
    expect(way(dance.sheet)).toBe('0-16 0-8');
    expect(dance.sheet.bars).toHaveLength(6);
  });

  it('goes on to its end where what comes again is written out, or nobody is sent back', async () => {
    const out = await typed('CDEF|GABc||AAAA|"^D.C."FFFF|CDEF|GABc|]');
    expect(way(out.sheet)).toBe('0-24');
    expect(way((await typed('CDEF|"^Coda"GABc|]')).sheet)).toBe('0-8');
  });

  it('is told so by MusicXML and by MuseScore, once for all who play', async () => {
    const note = (step: string) =>
      `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration></note>`;
    const says = (words: string, sound = '') =>
      `<direction><direction-type><words>${words}</words></direction-type>${sound}</direction>`;
    const part = (id: string) =>
      `<part id="${id}"><measure><attributes><divisions>1</divisions></attributes>${note('C')}${says('Fine')}</measure><measure>${note('D')}${says('D.C. al Fine', '<sound dacapo="yes"/>')}</measure></part>`;
    const xml = await read(
      `<score-partwise><part-list><score-part id="A"/><score-part id="B"/></part-list>${part('A')}${part('B')}</score-partwise>`,
      'made-up.musicxml',
    );
    expect(way(xml.sheet)).toBe('0-8 0-4');
    expect(xml.marks.map(({ says }) => says)).toEqual(['Fine', 'D.C. al Fine']);

    const measure = (inside: string, pitch: number) =>
      `<Measure>${inside}<voice><Chord><durationType>whole</durationType><Note><pitch>${pitch}</pitch></Note></Chord></voice></Measure>`;
    const jump =
      '<Jump><style>Repeat Text Right</style><jumpTo>segno</jumpTo><playUntil>coda</playUntil><continueAt>codab</continueAt></Jump>';
    const marker = (label: string) => `<Marker><label>${label}</label></Marker>`;
    const bars = [
      measure('', 60),
      measure(marker('segno') + marker('coda'), 62),
      measure(jump, 64),
      measure(marker('codab'), 65),
    ];
    const score = await read(
      `<museScore version="4.40"><Score><Part><Staff id="1"/></Part><Staff id="1">${bars.join('')}</Staff></Score></museScore>`,
      'made-up.mscx',
    );
    expect(way(score.sheet)).toBe('0-12 4-8 12-16');
  });
});

describe('the way through a page', () => {
  it('stands in its text, and stays the same when its bars are cut, joined and drawn anew', async () => {
    const { sheet } = await typed('CDEF|!segno!GGGG|"^Fine"cccc|FFFF|"^D.S. al Fine"EEEE|]');
    const whole = '0-20 4-12';
    expect(way(sheet)).toBe(whole);
    const { abc } = writeSheet(sheet);
    expect(way(readAbc(abc))).toBe(whole);
    expect(way(sheet, parseScore(abc).playOrder)).toBe(whole);
    const cut = cutBar(sheet, 1, 2 * Q);
    expect(cut.bars).toHaveLength(6);
    expect(way(cut)).toBe(whole);
    expect(way(takeBarLine(cut, 1)!)).toBe(whole);
    expect(way(barsAnew(sheet, 0))).toBe(whole);
  });

  it('is that of the piece for somebody who waits while others play', async () => {
    const page = await read(
      'X:1\nT:Made Up\nL:1/4\nM:4/4\n%%score 1 2\nK:C\nV:1\nV:2\n[V:1]|:z4|z4|cdef|gagf:|\nw:one two three four five six sev-en\n[V:2]CDEF|"^Fine"GABc|CCCC|"^D.C. al Fine"DDDD|\n',
      'made-up.abc',
    );
    const { page: own } = toKeep(page, { ...usualPick(page), tune: 0 });
    expect(way(page.sheet)).toBe('0-16 0-8');
    // Two bars of waiting are left out, and those who sing are through when the others end.
    expect(own.bars).toHaveLength(2);
    expect(way(own)).toBe('0-8');
  });
});

describe('a song from before', () => {
  const text = (bars: string) => `X:1\nT:Made Up\nM:4/4\nL:1/4\nK:C\n${bars}\n`;
  const order = (abc: string) => parseScore(abc).playOrder;

  it('goes where its words send whoever plays, wherever they stand', () => {
    const own = withItsTurns({ abc: text('CDEF|"^Fine"GABc|EEEE|"^D.C."DDDD|]') });
    expect(order(own.abc)).toEqual([0, 1, 2, 3, 0, 1]);
    const { abc, others } = withItsTurns({
      abc: text('GABc|EEEE|]'),
      others: { abc: text('CCCC|"^Fine"CCCC|"^D.C. al Fine"CCCC|]'), before: 1, after: 0 },
    });
    expect([order(abc), order(others!.abc)]).toEqual([
      [0, 1, 0],
      [0, 1, 2, 0, 1],
    ]);
  });

  it('stays as it is where it says nothing of that kind, knows its way, or has lost the sign', async () => {
    const { page } = toKeep(...(await kept('CDEF|"^Fine"GABc|EEEE|"^D.C."DDDD|]')));
    for (const abc of [
      readyToAdd(page).abc,
      text('CDEF|"^dolce"GABc|]'),
      text('CDEF|"^Fine"GABc|EEEE|"^D.S."DDDD|]'),
    ])
      expect(withItsTurns({ abc })).toEqual({ abc });
  });

  async function kept(bars: string) {
    const page = await typed(bars);
    return [page, usualPick(page)] as const;
  }
});
