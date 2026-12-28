// The famous moments that the pages of avaz begin with.

import { describe, expect, it } from 'vitest';
import { MOMENTS } from '../src/features/solo/famous';

/** The numbers and clock times in a text, in whichever figures they are written. */
const figuresIn = (text: string): string[] =>
  text
    .replace(/[۰-۹]/g, (figure) => String(figure.charCodeAt(0) - 0x6f0))
    .match(/\d+(?::\d\d)?/g) ?? [];

describe('the famous moments', () => {
  it('are each a film of its own, with a second to begin at', () => {
    for (const { film, from } of MOMENTS) {
      expect(film).toMatch(/^[\w-]{11}$/);
      expect(Number.isInteger(from) && from >= 0).toBe(true);
    }
    expect(new Set(MOMENTS.map(({ film }) => film)).size).toBe(MOMENTS.length);
  });

  it('say the same in both languages, and every second they name comes within half a minute', () => {
    for (const { says, from, film } of MOMENTS) {
      const [farsi, english] = says.map(figuresIn) as [string[], string[]];
      expect(farsi, film).toEqual(english);
      for (const time of farsi.filter((one) => one.includes(':'))) {
        const [minutes, seconds] = time.split(':').map(Number) as [number, number];
        const later = minutes * 60 + seconds - from;
        expect(later, `${film} ${time}`).toBeGreaterThanOrEqual(0);
        expect(later, `${film} ${time}`).toBeLessThanOrEqual(30);
      }
    }
  });
});
