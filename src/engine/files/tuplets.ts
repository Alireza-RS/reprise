// Runs of ten notes and more in the time of eight, or of thirty-five in the
// time of sixteen. The drawing library knows no number above nine. Such a run
// is written as several smaller ones, one after the other, that hold as many
// notes together and last exactly as long.

import { HAIR, TICKS_PER_WHOLE } from '../score/score';
import { BASES, eventTicks, type SheetEvent, type Tuplet } from '../score/sheet';
import { shapesFor } from '../score/spell';
import { groupTuplets } from './filesong';

const MOST = 9;

function divisor(a: number, b: number): number {
  return b === 0 ? a : divisor(b, a % b);
}

const baseOf = (event: SheetEvent, times: number) =>
  BASES.find((base) => base === event.shape.base * times);

/** Writes every group of a voice so that it can be drawn. `changed` when the page would look different. */
export function tameTuplets(events: readonly SheetEvent[]): {
  events: SheetEvent[];
  changed: boolean;
} {
  const out: SheetEvent[] = [];
  let changed = false;
  for (let from = 0; from < events.length;) {
    const { tuplet } = events[from]!;
    let to = from + 1;
    while (tuplet && events[to]?.tuplet && !events[to]!.opens) to += 1;
    const group = events.slice(from, to);
    from = to;
    if (!tuplet) {
      out.push(...group);
      continue;
    }
    // Two in the time of one, as fast repeated notes are written, or as many
    // as the shape says anyhow: other shapes say the same without a number.
    const times = tuplet.n / tuplet.of;
    if (Number.isInteger(Math.log2(times)) && group.every((e) => baseOf(e, times))) {
      for (const { tuplet: _t, opens: _o, ...plain } of group)
        out.push({ ...plain, shape: { ...plain.shape, base: baseOf(plain, times)! } });
      continue;
    }
    if (tuplet.n <= MOST) {
      out.push(...group);
      continue;
    }
    const by = divisor(tuplet.n, tuplet.of);
    const small: Tuplet = { n: tuplet.n / by, of: tuplet.of / by };
    if (small.n > 1 && small.n <= MOST) {
      out.push(...groupTuplets(group.map((e) => ({ ...e, tuplet: small }))));
      continue;
    }
    changed = true;
    out.push(...(split(group) ?? evened(group)));
  }
  return { events: out, changed };
}

/** A run of equal notes, as two or four smaller runs. Null when that cannot be done. */
function split(group: readonly SheetEvent[]): SheetEvent[] | null {
  const lasts = group.map(eventTicks);
  const whole = lasts.reduce((a, b) => a + b, 0);
  if (lasts.some((ticks) => Math.abs(ticks - lasts[0]!) > 1)) return null;
  for (const parts of [2, 4, 8]) {
    const time = whole / parts;
    const sizes = Array.from({ length: parts }, (_, i) =>
      Math.round(((i + 1) * group.length) / parts - Math.round((i * group.length) / parts)),
    );
    if (Math.max(...sizes) > MOST || Math.min(...sizes) < 1) continue;
    const plans = sizes.map((n) => {
      // The shape next below the time each note has: "five in the time of four".
      const base = BASES.find((b) => TICKS_PER_WHOLE / b <= (time / n) * 1.99);
      const of = base ? time / (TICKS_PER_WHOLE / base) : 0;
      return base && of >= 1 && Math.abs(of - Math.round(of)) * n < 0.01
        ? { n, of: Math.round(of), base }
        : null;
    });
    if (plans.some((plan) => !plan)) continue;
    let at = 0;
    return plans.flatMap((plan) =>
      group.slice(at, (at += plan!.n)).map((event, i): SheetEvent => {
        const { opens: _o, tuplet: _t, ...plain } = event;
        const shape = { base: plan!.base, dots: 0 } as const;
        if (plan!.n === plan!.of) return { ...plain, shape };
        const tuplet = { n: plan!.n, of: plan!.of };
        return { ...plain, shape, tuplet, ...(i === 0 ? { opens: true } : {}) };
      }),
    );
  }
  return null;
}

/** Any other group: every note begins at the nearest of 64 places, and lasts until the next one. */
function evened(group: readonly SheetEvent[]): SheetEvent[] {
  const whole = group.reduce((sum, e) => sum + eventTicks(e), 0);
  const step = TICKS_PER_WHOLE / 64;
  const out: SheetEvent[] = [];
  let at = 0;
  let written = 0;
  group.forEach((event, i) => {
    at += eventTicks(event);
    const end = i === group.length - 1 ? whole : Math.round(at / step) * step;
    const ticks = end - written;
    if (ticks <= HAIR) return;
    const {
      opens: _o,
      tuplet: _t,
      word: _w,
      joined: _j,
      chord: _c,
      grace: _g,
      signs: _s,
      ...bare
    } = event;
    const shapes = shapesFor(ticks);
    shapes.forEach((shape, k) => {
      const { opens: _p, tuplet: _u, ...first } = event;
      out.push({
        ...(k === 0 ? first : bare),
        shape,
        pitches: event.pitches.map((p) => (k < shapes.length - 1 ? { ...p, tie: true } : p)),
      });
    });
    written = end;
  });
  return out;
}
