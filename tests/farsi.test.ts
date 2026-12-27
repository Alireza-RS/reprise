// Numbers as they are written and said in Farsi.

import { describe, expect, it } from 'vitest';
import { clock, digits, distance, inWords, long, named, nth, signed } from '../src/app/farsi';

/** Without the marks that keep it in its own order inside a line from right to left. */
const bare = (text: string) => text.replace(/[\u2066\u2069]/g, '');

describe('numbers in Farsi', () => {
  it('are written in its figures, with the sign on their left', () => {
    expect(digits(6.1)).toBe('۶٫۱');
    expect([100, -350, 0].map((n) => bare(signed(n)))).toEqual(['+۱۰۰', '−۳۵۰', '۰']);
    expect(bare(clock(100.4))).toBe('۱:۴۰');
    // The marks are there, or a minus sign would be read on the other side.
    expect(signed(-350)).not.toBe(bare(signed(-350)));
  });

  it('are said as people say them', () => {
    expect([0, 13, 28, 100, 125].map(inWords)).toEqual([
      'صفر',
      'سیزده',
      'بیست و هشت',
      'صد',
      'صد و بیست و پنج',
    ]);
    expect([1, 2, 3, 12, 23, 30].map(nth)).toEqual([
      'اول',
      'دوم',
      'سوم',
      'دوازدهم',
      'بیست و سوم',
      'سی‌ام',
    ]);
    expect([28, 60, 100].map(long)).toEqual([
      'بیست و هشت ثانیه',
      'یک دقیقه',
      'یک دقیقه و چهل ثانیه',
    ]);
    expect(named(['یک', 'دو', 'سه'])).toBe('یک، دو و سه');
  });

  it('count a distance in quarters of a step, and a small one in cents', () => {
    expect([40, 100, 150, 200, 300, 350, 1200].map(distance)).toEqual([
      '۴۰ سِنت',
      'نیم‌پرده',
      'سه‌ربع پرده',
      'یک پرده',
      'یک پرده و نیم',
      'یک پرده و سه‌ربع',
      'یک اکتاو',
    ]);
  });
});
