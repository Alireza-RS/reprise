// Numbers as they are written in Farsi, and what the pages of avaz say with them.

import { describe, expect, it } from 'vitest';
import { clock, digits, named, signed } from '../src/app/farsi';
import { apartBy, listening, nameOf } from '../src/features/solo/words';

/** Without the marks that keep it in its own order inside a line from right to left. */
const bare = (text: string) => text.replace(/[\u2066\u2069]/g, '');

describe('numbers in Farsi', () => {
  it('are written in its figures, with a point, and with the sign on their left', () => {
    expect(digits(4.6)).toBe('۴.۶');
    expect([1.5, -3.5, 0].map((n) => bare(signed(n)))).toEqual(['+۱.۵', '−۳.۵', '۰']);
    expect(bare(clock(100.4))).toBe('۱:۴۰');
    // The marks are there, or a minus sign would be read on the other side.
    expect(signed(-3.5)).not.toBe(bare(signed(-3.5)));
    expect(named(['۱', '۲', '۳'])).toBe('۱، ۲ و ۳');
    expect(listening(0.45)[0]).toMatch(/ ۴۵٪$/);
  });

  it('count how far two heights lie apart in keys of a piano', () => {
    expect([20, 40, 100, -150, 300].map(apartBy)).toEqual([
      ['کمی', 'a little'],
      ['۰.۵ کلید پیانو', '0.5 piano keys'],
      ['۱ کلید پیانو', '1 piano key'],
      ['۱.۵ کلید پیانو', '1.5 piano keys'],
      ['۳ کلید پیانو', '3 piano keys'],
    ]);
    expect([137, -210, 498].map((cents) => nameOf(cents)[1])).toEqual(['+1.4', '−2.1', '+5']);
  });
});
