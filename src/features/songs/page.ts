// The part of the page that the editor shows: a few lines around the pen, as
// text to be drawn, and where in that text each note stands.

import { writeSheet } from '../../engine/score/abc';
import type { Place } from '../../engine/score/edit';
import type { Pen } from '../../engine/score/pen';
import { HAIR } from '../../engine/score/score';
import {
  barLength,
  freshId,
  inForce,
  meterTicks,
  someBars,
  type Sheet,
  type SheetBar,
  type SheetEvent,
} from '../../engine/score/sheet';
import { cutAt } from '../../engine/score/spell';

export interface PageView {
  abc: string;
  /** Every note, chord and rest that is shown, and where it stands in the text. */
  notes: { at: Place; char: number }[];
  /** Where the next note goes: behind the one at a place in the text, or before it. */
  caret: { char: number; side: 'before' | 'behind' } | null;
  /** The bars shown, by their places in the sheet: from this one, and up to but not with that one. */
  from: number;
  to: number;
}

/** How many bars are shown at once. Several staves are taller, so there are fewer. */
export function barsShown(sheet: Sheet): number {
  const staves = 1 + Math.max(...sheet.voices.map((v) => v.staff));
  return staves === 1 ? 12 : staves === 2 ? 8 : 4;
}

/** The first bar to show, so that a bar is among those shown. It stays as it is while it will do. */
export function windowFor(sheet: Sheet, bar: number, from: number): number {
  const count = barsShown(sheet);
  if (bar >= from && bar < from + count && from < sheet.bars.length) return from;
  // The bar stands in the last line but one, or the last, and what led up to it is seen above.
  return Math.max(0, (Math.floor(bar / 4) + 1) * 4 - count);
}

/** Whether the pen stands behind the last note of the page, in a bar that is full. */
export function isAtFullEnd({ sheet, at, writes }: Pen): boolean {
  const last = sheet.bars.length - 1;
  const bar = sheet.bars[last]!;
  return (
    writes &&
    at.bar === last &&
    at.event === bar.voices[at.voice]!.length - 1 &&
    barLength(bar) >= meterTicks(inForce(sheet)[last]!.meter) - HAIR
  );
}

/** Room in an empty bar: a rest as long as the bar that is not printed. */
function withRoom(sheet: Sheet): Sheet {
  const holds = inForce(sheet);
  const bars = sheet.bars.map((bar, b): SheetBar => {
    if (barLength(bar) > 0) return bar;
    const { meter } = holds[b]!;
    const room = cutAt(0, meterTicks(meter), meter, true).map((shape): SheetEvent => {
      return { pitches: [], shape, unseen: true };
    });
    return { ...bar, voices: bar.voices.map(() => room) };
  });
  return { ...sheet, bars };
}

/** The bars from `from` on, as they look with the pen on them. */
export function pageView(pen: Pen, from: number): PageView {
  const { sheet, at, writes } = pen;
  const beginsNew = isAtFullEnd(pen);
  // Where the bar is full the next note begins a new one, so that one is there already.
  const whole: Sheet = beginsNew
    ? {
        ...sheet,
        bars: [...sheet.bars, { id: freshId(sheet), voices: sheet.voices.map(() => []) }],
      }
    : sheet;
  const to = Math.min(whole.bars.length, from + barsShown(sheet) + (beginsNew ? 1 : 0));
  const isOpen = writes && to === whole.bars.length;
  // (The tempo stands in the line above the page, and here it would only take room.)
  const { tempo: _tempo, ...shown } = withRoom(someBars(whole, from, to - 1));
  const goesOn = to < whole.bars.length;
  const { abc, places } = writeSheet(shown, { bare: true, open: isOpen, goesOn });
  const notes: PageView['notes'] = [];
  places.forEach((voice, v) =>
    voice.forEach((bar, b) =>
      bar.forEach((char, e) => {
        // (What only makes room is not on the page.)
        if (sheet.bars[from + b]?.voices[v]?.[e])
          notes.push({ at: { voice: v, bar: from + b, event: e }, char });
      }),
    ),
  );
  const stand = beginsNew ? { ...at, bar: at.bar + 1, event: -1 } : at;
  const char = places[stand.voice]?.[stand.bar - from]?.[Math.max(0, stand.event)];
  return {
    abc,
    notes,
    caret:
      writes && char !== undefined ? { char, side: stand.event < 0 ? 'before' : 'behind' } : null,
    from,
    to: Math.min(to, sheet.bars.length),
  };
}
