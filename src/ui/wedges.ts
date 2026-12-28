// The wedges that say louder and softer, once more after the drawing library
// is done with them. It draws one from the left edge of a note to the left edge
// of another, straight through the letters that stand there. And one that lies
// under a single long note, which is how a singer swells, has no width at all.

import { placeOf } from './edges';

/** What the drawing library keeps about a note, a rest or a bar line: here only where it is. */
interface Placed {
  abselem?: { x: number };
}

const WEDGE = /^M (\S+) (\S+) L (\S+) (\S+) M (\S+) (\S+) L (\S+) (\S+)$/;
/** Room beside a letter, and the least that a wedge may be long: in the units of the picture. */
const GAP = 3;
const SHORTEST = 10;

const numberIn = (of: Element, letter: 'l' | 'v'): number =>
  Number(new RegExp(`abcjs-${letter}(\\d+)`).exec(of.getAttribute('class') ?? '')?.[1]);

/** `voices` holds what was drawn, for each line of the page and each voice on it. */
export function setWedges(host: Element, voices: readonly (readonly (readonly Placed[])[])[]) {
  const signs = [...host.querySelectorAll<SVGGraphicsElement>('.abcjs-dynamics')];
  const letters: { of: Element; line: number; box: DOMRect }[] = [];
  const edge = host.querySelector('svg')?.viewBox.baseVal.width ?? Infinity;
  const wedges: { of: Element; line: number; voice: number; y: string[]; ends: number[] }[] = [];
  for (const of of signs) {
    const [, left, a, right, b, , c, , d] = WEDGE.exec(of.getAttribute('d') ?? '') ?? [];
    const line = numberIn(of, 'l');
    if (a && b && c && d)
      wedges.push({
        of,
        line,
        voice: numberIn(of, 'v'),
        y: [a, b, c, d],
        ends: [Number(left), Number(right)],
      });
    else letters.push({ of, line, box: placeOf(of) });
  }
  for (const wedge of wedges) {
    const { line, voice, ends } = wedge;
    const from = ends[0]!;
    if (ends[1]! - from > 1) continue;
    // It lasts as long as its note does. Of two, the one that opens is the first.
    const isSame = (one: typeof wedge) =>
      one.line === line && one.voice === voice && one.ends[0] === from;
    const all = wedges
      .filter(isSame)
      .sort((one, other) => Number(closes(one)) - Number(closes(other)));
    const row = voices[line]?.[voice] ?? [];
    const at = row.findIndex(({ abselem }) => abselem && Math.abs(abselem.x - from) < 0.1);
    const to = row.slice(at + 1).find(({ abselem }) => abselem && abselem.x > from)?.abselem?.x;
    const each = ((to ?? from + 4 * SHORTEST) - GAP - from) / all.length;
    all.forEach((one, i) => (one.ends = [from + i * each, from + (i + 1) * each]));
  }
  for (const { of, line, y, ends } of wedges) {
    let [left, right] = ends as [number, number];
    let next = Infinity;
    let before: Element | undefined;
    const [top, bottom] = [Math.min(...y.map(Number)), Math.max(...y.map(Number))];
    for (const { of: letter, line: its, box } of letters) {
      if (its !== line || box.y > bottom || box.y + box.height < top) continue;
      const middle = box.x + box.width / 2;
      if (box.x > ends[0]! + GAP) next = Math.min(next, box.x - GAP);
      if (box.x + box.width < left || box.x > right) continue;
      const isFirst = box.x <= ends[0]! + GAP || middle - left < right - middle;
      if (isFirst) [left, before] = [Math.max(left, box.x + box.width + GAP), letter];
      else right = Math.min(right, box.x - GAP);
    }
    // Where two notes stand close together there may be no room beside the letter: then it goes on behind it.
    if (right - left < SHORTEST) right = Math.min(left + 2 * SHORTEST, next);
    // And between two letters that are no further apart than this, these two say it all.
    if (right - left < SHORTEST) {
      of.remove();
      continue;
    }
    // At the end of a line the letter makes room.
    const over = right - edge;
    if (over > 0 && before) {
      [left, right] = [left - over, edge];
      before.setAttribute('transform', `translate(${-over} 0)`);
    }
    const [a, b, c, d] = y;
    of.setAttribute('d', `M ${left} ${a} L ${right} ${b} M ${left} ${c} L ${right} ${d}`);
  }
}

const closes = ({ y: [a, b, c, d] }: { y: string[] }): boolean =>
  Number(c) - Number(a) > Number(d) - Number(b);
