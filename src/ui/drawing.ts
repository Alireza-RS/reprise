// Music drawn on the page. The drawing library turns ABC text into a picture;
// this file asks it to, breaks the lines for the width there is, and knows
// afterwards where on the picture each note of the text is.

import abcjs from 'abcjs';
import { lineStartsAsWritten, relining, type Relined } from '../engine/score/lines';
import {
  linesIn,
  needOf,
  needsOf,
  settingOf,
  textsIn,
  type Need,
  type Setting,
} from '../engine/score/room';
import { keepWhole } from './edges';
import { layLine, type Line, type News } from './grid';
import { setWedges } from './wedges';

export interface HowToDraw {
  /** Room for the lines, in the units of the drawing library. */
  staffWidth: number;
  scale: number;
  /** True for a single note on a short staff. */
  single?: boolean;
  /** Shift what is shown by this many semitones. */
  transpose?: number;
  /** The page is being written: its lines are not to be set anew with every note. */
  isWritten?: boolean;
  /** The lines of the text are the lines of the page. */
  asItStands?: boolean;
  /** What the piece asks for of which this is a part, so that all its parts are drawn in one size. */
  need?: Need;
}

/** A box on the page, in pixels from the top left corner of the element the music is drawn in. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Where a note, a chord or a rest is. */
export interface Spot extends Box {
  /** The middles of its heads from low to high. A rest has none. */
  heads: readonly { x: number; y: number }[];
  /** The five lines it stands on. */
  staff: Box;
  /** The lower edge of all that is drawn there: of the note, of the lines and of a sign for loud and soft under them. */
  under: number;
}

export interface Drawing {
  /**
   * How many times wider than its box the picture has to be: 1 when it fits. A single bar can
   * hold more notes than a phone's line has room for, and then the page is moved sideways.
   */
  wider: number;
  /** What was drawn for the note, chord or rest at a place in the text. */
  at(char: number): Element[];
  /** Where that is. What is not printed has a place too: the one that was kept free for it. */
  spot(char: number): Spot | null;
  /** The words over the notes, in the order in which they are come to. */
  said: readonly Words[];
}

/** Some words over the notes. */
export interface Words {
  /** All of them. On the page the last ones may be missing for want of room. */
  text: string;
  /** Where they are printed. */
  printed: readonly SVGElement[];
  /** The note they stand over, which lights up with them. */
  notes: readonly Element[];
}

/** What the drawing library keeps about one note, rest or bar line. */
interface Drawn {
  startChar?: number;
  endChar?: number;
  abselem?: { x: number; w: number; elemset?: Element[] };
}
interface Tune {
  lines?: { staff?: { voices: Drawn[][] }[] }[];
}

/** How far to both sides of a note a sign still counts as under it, in pixels: half a finger. */
const NEAR = 24;

/** Free room to both sides of the lines. */
export const PADDING = 4;
/** Where the page is not set in one size, a line that is too long is drawn so many times smaller at the most. */
const SMALLEST = 1.3;

const NOTHING: Drawing = { wider: 1, at: () => [], spot: () => null, said: [] };

/** As close as the notes of a line may stand that somebody writes, and as many bars as it is best to have on one. */
const SPACING = { minSpacing: 1.5, maxSpacing: 2.6, preferredMeasuresPerLine: 4 };
/** Several staves one above the other are tall, so there the notes stand closer and the lines hold more. */
const SPACING_OF_MANY = 1.2;

/**
 * The signs for loud and soft stand under the notes, and under the words where there are any. The
 * drawing library puts those of a singer above the staff, right under the words of the line before,
 * and there they seem to belong to that one. (Whoever says one of these has to say them all.)
 */
const PLACES = '%%vocal below\n%%volume below\n%%dynamic below\n%%ornament above\n';

/** The text with its lines broken for the room there is, and how its bars and its words for the speed are set. */
interface Fitted extends Relined {
  setting?: Setting;
  speed?: number;
}

type Reading = ReturnType<typeof relining>;

/** For a page that is being written: its lines hold what fits, and the drawing library spaces them. */
function asWritten(abc: string, { set }: Reading, how: HowToDraw): Fitted | null {
  // All bars on one line, to see how much room each of them needs.
  const [measured] = abcjs.tuneMetrics(set([0]).abc, { scale: how.scale } as never);
  const [line] = measured?.sections ?? [];
  if (!line) return null;
  const spacing = /^V:/m.test(abc) ? SPACING_OF_MANY : SPACING.minSpacing;
  const room = (how.staffWidth - line.left) / spacing / how.scale;
  return set(lineStartsAsWritten(line.measureWidths, room, SPACING.preferredMeasuresPerLine));
}

function fitted(abc: string, reading: Reading, how: HowToDraw): Fitted | null {
  if (how.asItStands) return null;
  if (how.isWritten) return asWritten(abc, reading, how);
  const { sheet, set } = reading;
  const needs = needsOf(sheet);
  const setting = settingOf(how.need ?? needOf(sheet, needs), how.staffWidth);
  const texts = textsIn(sheet, setting.room);
  return { ...set(linesIn(needs, setting), texts.sheet), setting, speed: texts.speed };
}

/** Draws a text into an element, in place of what was there. */
export function draw(host: HTMLElement, abc: string, how: HowToDraw): Drawing {
  let own: Fitted | null = null;
  let page: Reading | null = null;
  try {
    page = how.single ? null : relining(abc);
    own = page && fitted(abc, page, how);
  } catch {
    // Something the app's own reader does not know. It is drawn as it stands.
  }
  const setting = own?.setting;
  let news: News | null = null;
  /** (The library calls this for each line, with what puts its notes as close together as they can be.) */
  const lay = (line: Line, pack: () => void) => {
    news = layLine(line, pack, setting!, PADDING, news);
  };
  const room = setting?.room ?? how.staffWidth;
  // (The library takes the size of letters in points.)
  const head = own?.speed
    ? `${PLACES}%%tempofont "Times New Roman" ${0.75 * own.speed} bold\n`
    : PLACES;
  let tune: Tune | undefined;
  try {
    [tune] = abcjs.renderAbc(host, (own?.abc ?? abc).replace('\n', `\n${head}`), {
      add_classes: true,
      responsive: 'resize',
      staffwidth: room,
      scale: how.scale,
      paddingtop: 6,
      // Room under the lowest note for the pointer that marks the note to play.
      paddingbottom: how.single ? 6 : 20,
      paddingleft: PADDING,
      paddingright: PADDING,
      selectTypes: false,
      // Lines are refilled to the width at hand; the line breaks in the text are only a suggestion.
      ...(how.single || how.asItStands || own ? {} : { wrap: SPACING }),
      ...(setting ? { timeBasedLayout: { lay } } : {}),
      ...(how.transpose ? { visualTranspose: how.transpose } : {}),
    } as never) as unknown as Tune[];
  } catch {
    host.textContent = 'This notation could not be drawn.';
  }
  if (!tune) return NOTHING;
  keepWhole(host);
  setWedges(
    host,
    (tune.lines ?? []).flatMap(({ staff }) =>
      staff ? [staff.flatMap(({ voices }) => voices)] : [],
    ),
  );

  /** Everything that has a place in the text, in the order of the text, with the staff it was drawn on. */
  const all = (tune.lines ?? [])
    .flatMap(({ staff }, l) =>
      (staff ?? [])
        .flatMap(({ voices }, s) => voices.map((voice) => ({ voice, s })))
        .flatMap(({ voice, s }, v) => voice.map((drawn) => ({ drawn, l, s, v }))),
    )
    .filter(({ drawn }) => drawn.startChar !== undefined && drawn.abselem)
    .sort((a, b) => a.drawn.startChar! - b.drawn.startChar!);

  const find = (char: number) => {
    const inText = own ? own.charAt(char) : char;
    if (inText === null) return null;
    const here = inText + head.length;
    let [from, to] = [0, all.length];
    while (from < to) {
      const middle = (from + to) >> 1;
      if (all[middle]!.drawn.startChar! <= here) from = middle + 1;
      else to = middle;
    }
    const found = all[from - 1];
    return found && here < (found.drawn.endChar ?? 0) ? found : null;
  };

  /** From the numbers the library reckons with to pixels on the page. */
  const toPixels = (): ((x: number) => number) | null => {
    const svg = host.querySelector('svg');
    const matrix = svg?.getScreenCTM();
    const left = host.getBoundingClientRect().left;
    return matrix ? (x) => matrix.a * x + matrix.e - left : null;
  };

  const boxOf = (nodes: readonly Element[]): Box | null => {
    const frame = host.getBoundingClientRect();
    const boxes = nodes
      .map((node) => node.getBoundingClientRect())
      .filter((box) => box.width > 0 || box.height > 0);
    if (boxes.length === 0) return null;
    return {
      left: Math.min(...boxes.map((b) => b.left)) - frame.left,
      right: Math.max(...boxes.map((b) => b.right)) - frame.left,
      top: Math.min(...boxes.map((b) => b.top)) - frame.top,
      bottom: Math.max(...boxes.map((b) => b.bottom)) - frame.top,
    };
  };

  /** What stands at a place, with the lowest edge of it and of the signs right under it. */
  const withSigns = (spot: Omit<Spot, 'under'>, l: number, v: number): Spot => {
    const middle = (spot.left + spot.right) / 2;
    const signs = [...host.querySelectorAll(`.abcjs-dynamics.abcjs-l${l}.abcjs-v${v}`)]
      .map((sign) => boxOf([sign]))
      .filter((box) => box && box.left < middle + NEAR && box.right > middle - NEAR);
    const edges = [spot.bottom, spot.staff.bottom, ...signs.map((box) => box!.bottom)];
    return { ...spot, under: Math.max(...edges) };
  };

  const at = (char: number): Element[] => find(char)?.drawn.abselem?.elemset ?? [];
  const textsAt = (nodes: readonly Element[], name: string) =>
    nodes.flatMap((node) => [...node.querySelectorAll<SVGElement>(`text[data-name="${name}"]`)]);
  const said = (page?.said ?? []).map(({ char, text }): Words => {
    const notes = at(char);
    return { text, notes, printed: textsAt(notes, 'annotation') };
  });
  const { mood } = page?.sheet ?? {};
  const [first] = all;
  if (mood)
    said.unshift({
      text: mood,
      printed: textsAt([host], 'pre'),
      notes: first?.drawn.abselem?.elemset ?? [],
    });

  const wide = host.querySelector('svg')?.viewBox.baseVal.width ?? 0;
  const excess = how.single ? 1 : wide / (room + 2 * PADDING);
  return {
    // (What is too long by a hair is not worth a page that moves.)
    wider: setting ? (excess > 1.02 ? excess : 1) : Math.max(1, excess / SMALLEST),
    at,
    said,
    spot(char) {
      const found = find(char);
      if (!found) return null;
      const lines = host.querySelectorAll(`.abcjs-staff-wrapper.abcjs-l${found.l} .abcjs-staff`);
      const staff = lines[found.s] && boxOf([lines[found.s]!]);
      if (!staff) return null;
      const { abselem } = found.drawn;
      // The words under a note and the letters over it belong to it, but are not where it is.
      const parts = (abselem!.elemset ?? []).flatMap((node) =>
        [...node.children].filter((part) => part.tagName !== 'text'),
      );
      const heads = parts
        .filter((part) => part.classList.contains('abcjs-notehead'))
        .map((part) => boxOf([part])!)
        .filter(Boolean)
        .map((box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }))
        .sort((a, b) => b.y - a.y);
      const box = boxOf(parts);
      if (box) return withSigns({ ...box, heads, staff }, found.l, found.v);
      const pixels = toPixels();
      if (!pixels) return null;
      const left = pixels(abselem!.x);
      return withSigns({ ...staff, left, right: left + 10, heads: [], staff }, found.l, found.v);
    },
  };
}
