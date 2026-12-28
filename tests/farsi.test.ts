// Numbers as they are written in Farsi, and what the pages of avaz say with them.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clock, digits, isFarsi, named, signed } from '../src/app/farsi';
import drawn from '../borrowed/typefaces/nastaliq.json';
import { FREE_OF_IT, SUNG_LINE } from '../src/features/solo/passages';
import { IN_FARSI } from '../src/content/lessons/avaz/all';
import { AVAZES, DASTGAHS, voicesIn } from '../src/features/solo/daramad';
import { MOMENTS } from '../src/features/solo/famous';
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
      ['یه کم', 'a little'],
      ['۰.۵ کلید پیانو', '0.5 piano keys'],
      ['۱ کلید پیانو', '1 piano key'],
      ['۱.۵ کلید پیانو', '1.5 piano keys'],
      ['۳ کلید پیانو', '3 piano keys'],
    ]);
    expect([137, -210, 498].map((cents) => nameOf(cents)[1])).toEqual(['+1.4', '−2.1', '+5']);
  });
});

describe('Nastaliq', () => {
  it('is drawn as shapes wherever the app itself writes it (a new word is added in scripts/typefaces.py)', () => {
    const source = readdirSync('src', { recursive: true, withFileTypes: true })
      .filter((one) => /\.tsx?$/.test(one.name))
      .map((one) => readFileSync(`${one.parentPath}/${one.name}`, 'utf8'))
      .join('\n');
    const verses = [...source.matchAll(/halves: \['(.+?)', '(.+?)'\]/g)].flatMap(([, a, b]) => [
      a!,
      b!,
    ]);
    expect(verses.length).toBeGreaterThanOrEqual(32);
    const named = [
      ...verses,
      ...MOMENTS.map(({ who }) => who[0]),
      ...[...DASTGAHS, ...AVAZES].flatMap(voicesIn).map(({ title }) => title[0]),
      ...IN_FARSI.map(({ title }) => title[0]),
      'آواز سنتی',
      'نت اصلی',
      'دستگاه',
      'تحریر',
    ];
    const words = new Set(named.flatMap((line) => line.split(' ')).filter(isFarsi));
    expect([...words].filter((word) => !(word in drawn.words))).toEqual([]);
  });
});

describe('what the app says in Farsi', () => {
  const SUNG = [SUNG_LINE, FREE_OF_IT].flatMap(({ verse }) => verse.halves);
  it('is written the way it is spoken, all but the lines of the poets, what Shajarian said, and the names of programmes', () => {
    const solo = readdirSync('src/features/solo').map((name) => `features/solo/${name}`);
    const lessons = readdirSync('src/content/lessons/avaz').map(
      (name) => `content/lessons/avaz/${name}`,
    );
    const others = [...lessons, 'app/micwords.ts', 'ui/demos/avaz.tsx'];
    const shared = ['features/voice/parts.tsx', 'features/voice/Unhurt.tsx', 'ui/lesson/words.ts'];
    const bookish =
      /(?<![\u0600-\u06FF\u200c])(است|هستند|نیستند|را|یک|آن|همان|اگر|دیگر|دیگری|کمی|چیست|می‌شود|می‌کند|می‌گوید)(?![\u0600-\u06FF\u200c])|‌اند(?![\u0600-\u06FF])/;
    const found = [...solo, ...others, ...shared].flatMap((name) =>
      readFileSync(`src/${name}`, 'utf8')
        .replaceAll('آواز آموزش نیست، پرورش است.', '')
        // (Nor the words of a poem that a lesson takes apart, with their vowels on them.)
        .replace(/«…?([^»…]*)…?»/g, (quote, words: string) =>
          SUNG.some((half) => half.includes(words.replace(/[\u064B-\u0652]/g, ''))) ? '' : quote,
        )
        .split('\n')
        .filter(
          (line) =>
            bookish.test(line) && !/^\s*(\/\/|\/?\*|halves:|poem:|farsi:|programme:)/.test(line),
        )
        .map((line) => `${name}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });

  /** Every line of the app that has something in it. */
  const linesWith = (what: RegExp): string[] => {
    const files = readdirSync('src', { recursive: true, withFileTypes: true })
      .filter((one) => /\.(tsx?|css|json|html)$/.test(one.name))
      .map((one) => `${one.parentPath}/${one.name}`);
    expect(files.length).toBeGreaterThan(300);
    return [...files, 'index.html', 'README.md'].flatMap((name) =>
      readFileSync(name, 'utf8')
        .split('\n')
        .filter((line) => what.test(line))
        .map((line) => `${name}: ${line.trim()}`),
    );
  };

  it('has no small sign over the last ه of a word, nor the two strokes over an ا: nobody writes them outside of books', () => {
    expect(linesWith(/[\u0654\u0655\u06C0\u06C2\u064B]/)).toEqual([]);
  });

  it('does not call itself an اپ, which nobody says: it is a برنامه, where it has to be named at all', () => {
    expect(linesWith(/(?<![\u0600-\u06FF\u200c])اپ(?![\u0621-\u06D3\u200c])/)).toEqual([]);
  });
});
