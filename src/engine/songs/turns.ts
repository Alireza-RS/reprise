// Songs from before the app followed words such as "D.C. al Fine". They stand in
// the text of such a song, or in that of the others who play in it, and what
// they mean is worked out when it comes out of the record. Its bars stay as
// they are, since what was learned of it goes by them: whoever is sent off in
// the middle of a bar plays it to its end here.

import { readAbc } from '../score/abc';
import { waysIn, waysLine, waysWithin } from '../score/repeats';
import { eventTicks, type Sheet } from '../score/sheet';
import { isWay, lacksSign, leapsIn, NAMED, startsOf, waysOf, type Told } from '../score/ways';
import type { SongRecord } from './library';

/** What a text has in it that says such words, or draws such a sign. */
const MAY_SEND =
  /"\^[^"]*(\bd\. ?[cs]\b|capo|segno|coda|\bfin)|!(segno|coda|fine|d\.[cs]\.|dacapo|dacoda)/i;

/** What sends whoever plays elsewhere on a page, from this time on. */
function toldOn(sheet: Sheet, from: number): Told[] {
  const starts = startsOf(sheet);
  return sheet.bars.flatMap(({ voices }, b) =>
    voices.flatMap((events) => {
      let at = from + starts[b]!;
      return events.flatMap((event) => {
        const { signs = '', says = '' } = event;
        const drawn = [...signs.matchAll(/!([^!]+)!/g)].flatMap(([, name]) =>
          /^(segno|coda)$/.test(name!) ? [name!] : (NAMED[name!] ?? []),
        );
        const its = [...drawn, ...says.split(', ').filter(isWay)].map((text) => ({ at, text }));
        at += eventTicks(event);
        return its;
      });
    }),
  );
}

/** The lines that go into both texts of a song. */
function linesFor({ abc, others }: Texts): (string | null)[] {
  const own = readAbc(abc);
  const all = others && readAbc(others.abc);
  const before = others?.before ?? 0;
  const silent = own.voices.map(() => []);
  const page: Sheet = !all
    ? own
    : {
        ...all,
        voices: [...own.voices, ...all.voices],
        bars: all.bars.map((bar, b) => ({
          ...bar,
          voices: [...(own.bars[b - before]?.voices ?? silent), ...bar.voices],
        })),
      };
  const told = [...toldOn(own, startsOf(page)[before] ?? 0), ...(all ? toldOn(all, 0) : [])];
  // (Some versions lost the sign, and then nobody can tell from where it goes on.)
  if (told.length === 0 || lacksSign(told)) return [null, null];
  const whole = { ...page, ways: waysOf(page, leapsIn(page, told)) };
  return [
    waysLine({ ...own, ...waysWithin(whole, before, own) }),
    all ? waysLine({ ...all, ways: whole.ways }) : null,
  ];
}

type Texts = Pick<SongRecord, 'abc' | 'others'>;

/** What was worked out already: the library is made anew whenever the record changes. */
const known = new Map<string, (string | null)[]>();

/** A song that knows where its words send whoever plays. One that knows it already, or has no such words, stays as it is. */
export function withItsTurns<T extends Texts>(song: T): T {
  const { abc, others } = song;
  const texts = [abc, ...(others ? [others.abc] : [])];
  if (!texts.some((text) => MAY_SEND.test(text)) || texts.some((text) => waysIn(text))) return song;
  const name = texts.join('\n');
  const lines = known.get(name) ?? linesFor(song);
  known.set(name, lines);
  const withLine = (text: string, line: string | null) =>
    line ? text.replace(/^M:/m, () => `${line}\nM:`) : text;
  return {
    ...song,
    abc: withLine(abc, lines[0]!),
    ...(others ? { others: { ...others, abc: withLine(others.abc, lines[1]!) } } : {}),
  };
}
