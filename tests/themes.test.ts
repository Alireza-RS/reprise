import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOKS, lookOf } from '../src/app/looks';

// The looks are plain CSS. These tests read that CSS and measure it, so a
// colour changed by hand cannot quietly make text hard to read.

const css = readFileSync(new URL('../src/styles/base.css', import.meta.url), 'utf8');

type Palette = Record<string, string>;

function readLooks(): Map<string, Palette> {
  const out = new Map<string, Palette>();
  const block = /(?:^|\n)(?::root,\n)?\[data-theme='([a-z]+)'\] \{([^}]*)\}/g;
  for (const match of css.matchAll(block)) {
    const palette: Palette = {};
    for (const line of match[2]!.split(';')) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      palette[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
    out.set(match[1]!, palette);
  }
  return out;
}

const channels = (hex: string): number[] => {
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`Not a six-figure colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
};

/** Relative luminance as WCAG 2 defines it: 0 for black, 1 for white. */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Contrast between two colours, from 1 (the same) to 21 (black on white). */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** What the browser makes of color-mix(in srgb, a share, b). */
function mix(a: string, share: number, b: string): string {
  const [ca, cb] = [channels(a), channels(b)];
  return `#${ca
    .map((v, i) =>
      Math.round(v * share + cb[i]! * (1 - share))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

const looks = readLooks();

describe('the looks', () => {
  it('lists exactly the looks that the stylesheet defines', () => {
    expect([...looks.keys()].sort()).toEqual(LOOKS.map((look) => look.id).sort());
    expect(looks.has(DEFAULT_LOOK)).toBe(true);
  });

  it('starts the stylesheet with the default look, for a page that names none', () => {
    expect(css).toContain(`:root,\n[data-theme='${DEFAULT_LOOK}'] {`);
  });

  it('falls back to the default look for an id it does not know', () => {
    expect(lookOf('no-such-look').id).toBe(DEFAULT_LOOK);
    expect(lookOf(undefined).id).toBe(DEFAULT_LOOK);
    expect(lookOf('paper').id).toBe('paper');
  });

  it('gives every look the same set of colours', () => {
    const wanted = Object.keys(looks.get(DEFAULT_LOOK)!).sort();
    expect(wanted.length).toBeGreaterThan(15);
    for (const [id, palette] of looks)
      expect([id, Object.keys(palette).sort()]).toEqual([id, wanted]);
  });

  it('tells the browser whether each look is dark or light', () => {
    for (const look of LOOKS) {
      const palette = looks.get(look.id)!;
      expect([look.id, palette['color-scheme']]).toEqual([look.id, look.scheme]);
      const paperIsDark = luminance(palette['--paper']!) < 0.2;
      expect([look.id, paperIsDark]).toEqual([look.id, look.scheme === 'dark']);
    }
  });

  // 4.5 to 1 is the WCAG AA line for ordinary text; 3 to 1 for shapes that carry meaning.
  for (const look of LOOKS) {
    it(`keeps text readable in ${look.name}`, () => {
      const p = looks.get(look.id)!;
      const c = (name: string) => p[`--${name}`]!;
      const checks: [string, string, string, number][] = [];
      for (const ground of ['paper', 'card', 'soft']) {
        checks.push([`text on ${ground}`, c('ink'), c(ground), 7]);
        checks.push([`quiet text on ${ground}`, c('muted'), c(ground), 4.5]);
        checks.push([`links on ${ground}`, c('link'), c(ground), 4.5]);
      }
      checks.push(['text on a filled button', c('accent-ink'), c('accent'), 4.5]);
      checks.push(['a notice (page colour on text colour)', c('paper'), c('ink'), 7]);
      for (const mark of ['good', 'bad', 'warn']) {
        checks.push([`${mark} as text on a panel`, c(mark), c('card'), 4.5]);
        checks.push([`${mark} as text on the page`, c(mark), c('paper'), 4.5]);
        checks.push([`text on a ${mark} tint`, c('ink'), mix(c(mark), 0.22, c('card')), 4.5]);
      }
      checks.push(['letters on white keys', c('key-ink'), c('key-white'), 4.5]);
      checks.push([
        'letters on a white key marked right',
        c('key-ink'),
        mix(c('good'), 0.55, c('key-white')),
        4.5,
      ]);
      checks.push([
        'letters on a white key marked wrong',
        c('key-ink'),
        mix(c('bad'), 0.55, c('key-white')),
        4.5,
      ]);
      checks.push(['letters on black keys', c('key-black-ink'), c('key-black'), 4.5]);
      checks.push(['a filled shape on the page', c('accent'), c('paper'), 3]);
      checks.push(['a filled shape on a panel', c('accent'), c('card'), 3]);
      checks.push(['white keys against black keys', c('key-white'), c('key-black'), 7]);
      const failed = checks
        .map(([what, a, b, least]) => ({ what, ratio: contrast(a, b), least }))
        .filter((check) => check.ratio < check.least)
        .map((check) => `${check.what}: ${check.ratio.toFixed(2)} (needs ${check.least})`);
      expect(failed).toEqual([]);
    });
  }

  it('measures contrast the way the standard does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(mix('#000000', 0.5, '#ffffff')).toBe('#808080');
  });
});
