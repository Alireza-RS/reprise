// Words in Nastaliq: titles, names and lines of verse.
//
// A line of calligraphy is cut by a reed, and its edge is as sharp as a knife's.
// The letters of a screen are not: Windows draws them with blue and orange
// fringes, and light letters on a dark page a fifth thicker than they are. So
// what the app itself writes in this hand is drawn as shapes, which a browser
// fills exactly, on every screen. scripts/typefaces.py takes the shapes from the
// typeface as its calligrapher drew it. Only what somebody else has written, such
// as the name of a recording, is set in the typeface itself.

import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { inflate } from '../engine/files/zip';

interface Drawn {
  /** So many units are as long as the letters are large. */
  fine: number;
  /** Between two words. */
  gap: number;
  /** The outlines of the letters. Of every line in them: where it begins, and how it goes on. */
  shapes: readonly (readonly (number | string)[])[];
  /** How wide a word is, and how far it reaches up. After that, three by three, which outline stands in it, and where. */
  words: Readonly<Record<string, readonly number[]>>;
}

const drawn = signal<Drawn | null>(null);
let asked: Promise<void> | null = null;

/** Unpacks the shapes. Until they are there, and where they cannot be had, the typeface stands in for them. */
function unpack(): Promise<void> {
  asked ??= import('../../borrowed/typefaces/nastaliq.json?packed').then(
    async ({ default: packed }) => {
      const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
      const text = new TextDecoder().decode(await inflate(bytes, 'deflate-raw', 'nastaliq'));
      drawn.value = JSON.parse(text) as Drawn;
    },
  );
  // (A web page fetches them from its own site, which can fail. Then the next one who asks tries again.)
  asked.catch(() => (asked = null));
  return asked;
}

const wordsOf = (text: string): string[] => text.split(' ').filter(Boolean);

/** All letters of a word as one path. */
function pathOf({ shapes }: Drawn, [, , ...places]: readonly number[]): string {
  let d = '';
  for (let at = 0; at < places.length; at += 3) {
    const [which, x, y] = places.slice(at, at + 3) as [number, number, number];
    const lines = shapes[which]!;
    for (let k = 0; k < lines.length; k += 3)
      d += `M${x + Number(lines[k])} ${y + Number(lines[k + 1])}${lines[k + 2]}`;
  }
  return d;
}

/** How wide a line is, measured by the size of its letters. Null where it is not drawn. */
export function widthOf(text: string): number | null {
  const all = drawn.value;
  if (!all) return null;
  const words = wordsOf(text).map((word) => all.words[word]?.[0]);
  return words.every((width) => width !== undefined)
    ? (words.reduce((sum, width) => sum + width, 0) + all.gap * (words.length - 1)) / all.fine
    : null;
}

/** How far a line reaches up from where it stands, measured by the size of its letters. Null where it is not drawn. */
export function heightOf(text: string): number | null {
  const all = drawn.value;
  const words = all && wordsOf(text).map((word) => all.words[word]?.[1] ?? Infinity);
  const high = words ? Math.max(...words) / all.fine : Infinity;
  return Number.isFinite(high) ? high : null;
}

/** `now`: which of its words is being sung, counted from 0. */
export function Nastaliq({ text, now = -1 }: { text: string; now?: number }) {
  useEffect(() => void unpack().catch(() => {}), []);
  const all = drawn.value;
  const words = wordsOf(text);
  if (!all || widthOf(text) === null) return <span class="penned">{text}</span>;
  return (
    <>
      <span class="unseen">{text}</span>
      {words.map((word, k) => {
        const own = all.words[word]!;
        const wide = own[0]!;
        return (
          <>
            {k > 0 && ' '}
            <svg
              class={k === now ? 'pen now' : 'pen'}
              viewBox={`0 ${-all.fine} ${wide} ${all.fine}`}
              style={{ width: `${wide / all.fine}em` }}
              aria-hidden="true"
            >
              <path d={pathOf(all, own)} />
            </svg>
          </>
        );
      })}
    </>
  );
}
