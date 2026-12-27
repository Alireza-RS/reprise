// Nothing that is drawn is cut off at the right edge of the picture. The
// drawing library makes the picture as wide as the notes and their words. It
// does not count the letters for loud and soft under the last note of a line,
// the number of an ending whose first bar stands on the next line, and a
// single bar that is wider than the page. All of these ran out of the picture.

/** Room that stays free at the right edge, in the units of the picture. */
const MARGIN = 2;
/** From a bracket to the number in it. */
const TO_NUMBER = 5;
/** How far before the first note of a line a bracket begins, and how long its hook is. */
const BEFORE = 8;
const HOOK = 20;

const lineOf = (of: Element): number =>
  Number(/abcjs-l(\d+)/.exec(of.getAttribute('class') ?? '')?.[1]);
const rightOf = ({ x, width }: DOMRect): number => x + width;

/** Where a sign lies, also after it was moved. */
export function placeOf(sign: SVGGraphicsElement): DOMRect {
  const { x, y, width, height } = sign.getBBox();
  const moved = sign.transform.baseVal.consolidate()?.matrix.e ?? 0;
  return new DOMRect(x + moved, y, width, height);
}

/** A line of music: the element that holds it, and where its staff ends. */
interface Line {
  of: Element;
  end: number;
}

/** An ending that begins behind the last bar line of a line begins on the next line, with its number. */
function moveNumbers(host: Element, lines: ReadonlyMap<number, Line>): void {
  const endings = [...host.querySelectorAll('.abcjs-ending')];
  for (const ending of endings) {
    const [number, bracket] = [ending.querySelector('text'), ending.querySelector('path')];
    const [, x, y] = /^M (\S+) (\S+)/.exec(bracket?.getAttribute('d') ?? '') ?? [];
    const line = lineOf(ending);
    if (!number || Number(x) < (lines.get(line)?.end ?? Infinity) - 1) continue;
    const goesOn = endings.find((one) => lineOf(one) === line + 1 && !one.querySelector('text'));
    const path = goesOn?.querySelector('path');
    // The last stroke of a bracket is the long one over the bars.
    const [, over, to] = /M \S+ (\S+) L (\S+) \S+\s*$/.exec(path?.getAttribute('d') ?? '') ?? [];
    if (!path || !over || !to) continue;
    const first = lines
      .get(line + 1)
      ?.of.querySelector<SVGGraphicsElement>('.abcjs-note, .abcjs-rest');
    const from = first ? first.getBBox().x - BEFORE : 0;
    const under = Number(over) + HOOK;
    const isClosed = /^M .* M /.test(path.getAttribute('d')!);
    path.setAttribute(
      'd',
      `M ${from} ${over} L ${from} ${under} ${isClosed ? `M ${to} ${over} L ${to} ${under} ` : ''}M ${from} ${over} L ${to} ${over}`,
    );
    const below = Number(number.getAttribute('y')) - Number(y);
    for (const part of [number, ...number.querySelectorAll('tspan')]) {
      part.setAttribute('x', String(from + TO_NUMBER));
      if (part.hasAttribute('y')) part.setAttribute('y', String(Number(over) + below));
    }
    path.after(number);
    ending.remove();
  }
}

/** Brings everything back into the picture, and makes that wider where it has to be. */
export function keepWhole(host: Element): void {
  const svg = host.querySelector('svg');
  if (!svg) return;
  const { width, height } = svg.viewBox.baseVal;
  if (rightOf(svg.getBBox()) <= width) return;
  const lines = new Map(
    [...host.querySelectorAll('.abcjs-staff-wrapper')].map((of): [number, Line] => {
      const staff = of.querySelector<SVGGraphicsElement>('.abcjs-staff');
      return [lineOf(of), { of, end: staff ? rightOf(staff.getBBox()) : width }];
    }),
  );
  moveNumbers(host, lines);
  const edge = Math.max(width, ...[...lines.values()].map(({ end }) => end));
  for (const sign of host.querySelectorAll<SVGGraphicsElement>('.abcjs-dynamics')) {
    const over = rightOf(sign.getBBox());
    if (over <= edge) continue;
    const to = Math.min(edge - MARGIN, lines.get(lineOf(sign))?.end ?? edge);
    sign.setAttribute('transform', `translate(${to - over} 0)`);
  }
  const needs = rightOf(svg.getBBox()) + MARGIN;
  if (needs <= width + MARGIN) return;
  svg.setAttribute('viewBox', `0 0 ${needs} ${height}`);
  // The library holds the picture's height in step with its width by the room under this element.
  svg.parentElement!.style.paddingBottom = `${(100 * height) / needs}%`;
}
