// Farsi: a text in both languages, and numbers as they are written and said.

/** A text in both: the Farsi, which is read first, and the English that stands under it. */
export type Both = readonly [fa: string, en: string];

/** A line of a poet: its two halves, what it says in English, and whose it is. */
export interface Verse {
  halves: readonly [string, string];
  en: string;
  by: Both;
}

/** Whether something is written in Farsi letters, such as the title that somebody gave a song. */
export const isFarsi = (text: string): boolean => /[\u0620-\u06D3]/.test(text);

const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
/** Keeps a number with a sign, or a time, in its own order inside a line that runs from right to left. */
const apart = (text: string): string => `\u2066${text}\u2069`;

/** 6.1 → ۶٫۱ */
export const digits = (n: number | string): string =>
  String(n)
    .replace('.', '٫')
    .replace(/\d/g, (d) => DIGITS[Number(d)]!);

/** 100 → +۱۰۰, with the sign on its left. */
export const signed = (n: number): string =>
  n === 0 ? digits(0) : apart(`${n > 0 ? '+' : '−'}${digits(Math.abs(n))}`);

/** 100 seconds → ۱:۴۰ */
export function clock(seconds: number): string {
  const all = Math.round(seconds);
  return apart(digits(`${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`));
}

const ONES =
  'صفر یک دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده'.split(
    ' ',
  );
const TENS = '- - بیست سی چهل پنجاه شصت هفتاد هشتاد نود'.split(' ');
const HUNDREDS = '- صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد'.split(' ');

/** 13 → سیزده, for whole numbers below a thousand. Longer ones stay digits. */
export function inWords(n: number): string {
  if (n >= 1000) return digits(n);
  const parts: string[] = [];
  const rest = n % 100;
  if (n >= 100) parts.push(HUNDREDS[Math.floor(n / 100)]!);
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)]!);
  const last = rest >= 20 ? rest % 10 : rest;
  if (last > 0 || n === 0) parts.push(ONES[last]!);
  return parts.join(' و ');
}

/** 1 → اول, 3 → سوم, 12 → دوازدهم, 30 → سی‌ام */
export function nth(n: number): string {
  if (n === 1) return 'اول';
  const word = inWords(n);
  if (word.endsWith('سه')) return `${word.slice(0, -1)}وم`;
  return word.endsWith('ی') ? `${word}‌ام` : `${word}م`;
}

/** 100 seconds → یک دقیقه و چهل ثانیه */
export function long(seconds: number): string {
  const all = Math.round(seconds);
  const [minutes, rest] = [Math.floor(all / 60), all % 60];
  return [
    ...(minutes > 0 ? [`${inWords(minutes)} دقیقه`] : []),
    ...(rest > 0 || minutes === 0 ? [`${inWords(rest)} ثانیه`] : []),
  ].join(' و ');
}

/**
 * How far apart two heights are, as it is said in this music: in quarters of a whole step. 100 cents are
 * نیم‌پرده, 150 are سه‌ربع پرده, 300 are یک پرده و نیم. What is smaller than that is said in cents.
 */
export function distance(cents: number): string {
  const far = Math.abs(cents);
  if (far < 75) return `${digits(Math.round(far))} سِنت`;
  const quarters = Math.round(far / 50);
  const octaves = Math.floor(quarters / 24);
  const whole = Math.floor((quarters % 24) / 4);
  const rest = ['', 'ربع', 'نیم', 'سه‌ربع'][quarters % 4]!;
  return [
    ...(octaves > 0 ? [`${inWords(octaves)} اکتاو`] : []),
    ...(whole > 0 ? [`${inWords(whole)} پرده`] : []),
    ...(rest ? [whole > 0 ? rest : rest === 'نیم' ? 'نیم‌پرده' : `${rest} پرده`] : []),
  ].join(' و ');
}

/** «یک»، «یک و دو»، «یک، دو و سه» */
export function named(all: readonly string[]): string {
  const last = all.at(-1) ?? '';
  return all.length < 2 ? last : `${all.slice(0, -1).join('، ')} و ${last}`;
}
