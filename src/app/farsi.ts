// Farsi: a text in both languages, and numbers as they are written in it.

/** A text in both: the Farsi, which is read first, and the English that stands under it. */
export type Both = readonly [fa: string, en: string];

/** A line of a poet: its two halves, what it says in English, and whose it is. */
export interface Verse {
  /**
   * Both are drawn equally wide. What the shorter one lacks goes into a letter of it, the way a
   * calligrapher does it: a ـ behind that letter calls for the long form of it.
   */
  halves: readonly [string, string];
  en: string;
  by: Both;
}

/** Whether something is written in Farsi letters, such as the title that somebody gave a song. */
export const isFarsi = (text: string): boolean => /[\u0620-\u06D3]/.test(text);

const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
/** Keeps a number with a sign, or a time, in its own order inside a line that runs from right to left. */
const apart = (text: string): string => `\u2066${text}\u2069`;

/** 4.6 → ۴.۶ */
export const digits = (n: number | string): string =>
  String(n).replace(/\d/g, (d) => DIGITS[Number(d)]!);

/** 1.5 → +۱.۵, with the sign on its left. */
export const signed = (n: number): string =>
  n === 0 ? digits(0) : apart(`${n > 0 ? '+' : '−'}${digits(Math.abs(n))}`);

/** 100 seconds → ۱:۴۰ */
export function clock(seconds: number): string {
  const all = Math.round(seconds);
  return apart(digits(`${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`));
}

/** «۱»، «۱ و ۲»، «۱، ۲ و ۳» */
export function named(all: readonly string[]): string {
  const last = all.at(-1) ?? '';
  return all.length < 2 ? last : `${all.slice(0, -1).join('، ')} و ${last}`;
}
