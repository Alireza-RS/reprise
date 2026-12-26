import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LOOK_FOR,
  LOOK_KEY,
  lookFromNote,
  lookNote,
  LOOKS,
  lookOf,
  lookToWear,
  type LookChoice,
} from '../src/app/looks';
import { ADDED_NAMES, faultsIn, pairsOf } from '../src/app/colours';
import { COLOURS_KEY } from '../src/app/paint';
import { colourOf, looks, looksCss, paletteOf, readLooks } from './helpers/looks';

// The looks are plain CSS. These tests read that CSS and measure it, so a
// colour changed by hand cannot quietly make text hard to read, and a look
// cannot be added with a name missing.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = looksCss;
const fontsCss = read('../src/styles/fonts.css');
/** What surrounds the app: the page it has to itself, or its box in a tab of Obsidian. */
const aroundCss = { page: read('../src/styles/page.css'), box: read('../src/styles/box.css') };
const indexHtml = read('../index.html');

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

describe('the looks', () => {
  it('lists exactly the looks that the stylesheet defines', () => {
    expect([...looks.keys()].sort()).toEqual(LOOKS.map((look) => look.id).sort());
    for (const scheme of ['light', 'dark'] as const)
      expect(LOOKS.find((look) => look.id === LOOK_FOR[scheme])?.scheme).toBe(scheme);
  });

  it('starts the page in the light look where no script runs', () => {
    expect(indexHtml).toContain(`<html lang="en" data-theme="${LOOK_FOR.light}">`);
    const starting = looks.get(LOOK_FOR.light)!;
    expect(indexHtml).toContain(`<meta name="theme-color" content="${starting['--paper']}" />`);
    expect(indexHtml).toContain(
      `<meta name="color-scheme" content="${starting['color-scheme']}" />`,
    );
  });

  it('falls back to the starting look for an id it does not know', () => {
    expect(lookOf('no-such-look').id).toBe(LOOK_FOR.light);
    expect(lookOf(undefined).id).toBe(LOOK_FOR.light);
    expect(lookOf('paper').id).toBe('paper');
  });

  const choices: LookChoice[] = (['follow', 'light', 'dark'] as const).flatMap((scheme) =>
    ['folio', 'daylight'].flatMap((lookLight) =>
      ['nocturne', 'ember'].map((lookDark) => ({ scheme, lookLight, lookDark })),
    ),
  );

  it('are worn by the learner’s choice, and by what is around the app only when that was asked for', () => {
    const { lookLight, lookDark } = { lookLight: 'daylight', lookDark: 'ember' };
    const worn = (scheme: LookChoice['scheme']) =>
      [false, true].map((dark) => lookToWear({ scheme, lookLight, lookDark }, dark).id);
    expect(worn('follow')).toEqual(['daylight', 'ember']);
    expect(worn('light')).toEqual(['daylight', 'daylight']);
    expect(worn('dark')).toEqual(['ember', 'ember']);
    // A dark look can never be worn as the light one, whatever a changed file says.
    const mixed = { scheme: 'follow', lookLight: 'ember', lookDark: 'gone' } as const;
    expect([false, true].map((dark) => lookToWear(mixed, dark).id)).toEqual([
      LOOK_FOR.light,
      LOOK_FOR.dark,
    ]);
  });

  it('are noted for the next start, and read back the same', () => {
    for (const choice of choices)
      for (const dark of [false, true])
        expect(lookFromNote(lookNote(choice), dark).id).toBe(lookToWear(choice, dark).id);
    expect(lookNote(choices[0]!)).toBe('folio nocturne');
    // Nothing noted yet, a note from before there were two, and one that makes no sense.
    expect(lookFromNote(null, true).id).toBe(LOOK_FOR.dark);
    expect(lookFromNote('charcoal', false).id).toBe('charcoal');
    expect(lookFromNote('? !', true).id).toBe(LOOK_FOR.dark);
  });

  it('are put on by the first lines of the page just as the app itself would', () => {
    const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)![1]!;
    const colours: Record<string, string> = {};
    /** Runs those lines on a pretend page and says which look it ends up in. */
    const look = (
      note: string | null | Error,
      dark: boolean,
      own: string | null = null,
    ): string => {
      let worn = '';
      for (const name of Object.keys(colours)) delete colours[name];
      const localStorage = {
        getItem(key: string) {
          expect([LOOK_KEY, COLOURS_KEY]).toContain(key);
          if (note instanceof Error) throw note;
          return key === LOOK_KEY ? note : own;
        },
      };
      const matchMedia = (query: string) => {
        expect(query).toBe('(prefers-color-scheme: dark)');
        return { matches: dark };
      };
      const root = {
        setAttribute: (_: string, value: string) => (worn = value),
        style: { setProperty: (name: string, value: string) => (colours[name] = value) },
      };
      new Function('localStorage', 'matchMedia', 'document', script)(localStorage, matchMedia, {
        documentElement: root,
      });
      return worn;
    };
    for (const dark of [false, true]) {
      expect(look(null, dark)).toBe(dark ? LOOK_FOR.dark : LOOK_FOR.light);
      expect(look(new Error('no storage here'), dark)).toBe(dark ? LOOK_FOR.dark : LOOK_FOR.light);
      for (const choice of choices)
        expect(look(lookNote(choice), dark)).toBe(lookToWear(choice, dark).id);
    }
    // With colours of the learner's own on it: those of the look that is worn, and no others.
    const own = JSON.stringify({
      folio: { paper: '#ffeedd', 'key-ink': '#010203' },
      ember: { ink: '#eeeeee' },
    });
    expect(look('folio ember', false, own)).toBe('folio');
    expect(colours).toEqual({ '--paper': '#ffeedd', '--key-ink': '#010203' });
    expect(look('folio ember', true, own)).toBe('ember');
    expect(colours).toEqual({ '--ink': '#eeeeee' });
    expect(look('daylight', false, own)).toBe('daylight');
    expect(colours).toEqual({});
    // A note that has been spoiled does no harm.
    for (const spoiled of ['{', 'null', '7', '{"folio":7}', '""'])
      expect(look('folio ember', false, spoiled)).toBe('folio');
  });

  it('gives every look the same set of named values', () => {
    const wanted = Object.keys(looks.get(LOOK_FOR.light)!).sort();
    expect(wanted.length).toBeGreaterThan(60);
    for (const [id, palette] of looks)
      expect([id, Object.keys(palette).sort()]).toEqual([id, wanted]);
  });

  it('uses no name that the looks do not define', () => {
    const defined = new Set(Object.keys(looks.get(LOOK_FOR.light)!));
    const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]!));
    // What a part of the page sets for itself: the margin a lesson's numbers stand in, the colours of a card.
    const own = new Set([...css.matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!));
    const rest = [...used].filter((name) => !defined.has(name) && !own.has(name));
    // And some that are set from outside: how far along a slider stands, by the slider; how many bars
    // a section of a song has, by its box; how many bars a line of a hit has, how wide each of them
    // is and how high its chords stand, by the line; how many steps a bar of drums has, by its grid;
    // the text of a card whose colour is the learner's own; and one that Obsidian sets on a phone.
    // Each rule that uses one has something to fall back on.
    const added = ADDED_NAMES.map((name) => `--${name}`);
    const boxes = ['--long', '--share', '--bars', '--rows', '--wide', '--far', '--need', '--steps'];
    expect(rest.sort()).toEqual([...added, ...boxes, '--view-bottom-spacing'].sort());
    for (const name of rest)
      expect(
        css.match(new RegExp(`var\\(${name}(?!, (0|1|16|0px|var\\(--tone-ink\\))\\))`, 'g')),
      ).toBeNull();
  });

  it('fills every one of those names from Obsidian where the settings stand among its own', () => {
    const host = readLooks(read('../src/styles/host.css'));
    expect([...host.keys()]).toEqual(['host']);
    const wanted = Object.keys(looks.get(LOOK_FOR.light)!).filter((name) => name.startsWith('--'));
    expect(Object.keys(host.get('host')!).sort()).toEqual(wanted.sort());
  });

  it('tells the browser whether each look is dark or light', () => {
    for (const look of LOOKS) {
      const palette = looks.get(look.id)!;
      expect([look.id, palette['color-scheme']]).toEqual([look.id, look.scheme]);
      const paperIsDark = luminance(palette['--paper']!) < 0.2;
      expect([look.id, paperIsDark]).toEqual([look.id, look.scheme === 'dark']);
    }
  });

  it('sets each look in the typefaces and corners of its family', () => {
    for (const look of LOOKS) {
      const p = looks.get(look.id)!;
      const folio = look.family === 'folio';
      expect([look.id, p['--font-body']!.startsWith("'DM Mono'")]).toEqual([look.id, folio]);
      expect([look.id, p['--font-display']!.startsWith("'Cormorant Garamond'")]).toEqual([
        look.id,
        folio,
      ]);
      expect([look.id, p['--font-title']!.startsWith("'Playfair Display'")]).toEqual([
        look.id,
        folio,
      ]);
      expect([look.id, p['--radius'] === '0px']).toEqual([look.id, folio]);
      // Every stack ends in a kind of typeface the device is sure to have.
      for (const name of ['--font-body', '--font-display', '--font-title', '--font-label'])
        if (!p[name]!.startsWith('var('))
          expect([look.id, name, /(serif|sans-serif|monospace)$/.test(p[name]!)]).toEqual([
            look.id,
            name,
            true,
          ]);
    }
  });

  // 4.5 to 1 is the WCAG AA line for ordinary text; 3 to 1 for large text and
  // for shapes that carry meaning.
  for (const look of LOOKS) {
    it(`keeps text readable in ${look.name}`, () => {
      const c = (name: string) => colourOf(look.id, name);
      const checks: [string, string, string, number][] = [];
      for (const ground of ['paper', 'card', 'soft']) {
        checks.push([`text on ${ground}`, c('ink'), c(ground), 7]);
        checks.push([`quiet text on ${ground}`, c('muted'), c(ground), 4.5]);
        checks.push([`links on ${ground}`, c('link'), c(ground), 4.5]);
      }
      checks.push(['text on a filled mark', c('accent-ink'), c('accent'), 4.5]);
      checks.push(['text on the main button', c('primary-ink'), c('primary'), 4.5]);
      checks.push(['the main button on the page', c('primary'), c('paper'), 3]);
      checks.push(['the main button on a panel', c('primary'), c('card'), 3]);
      checks.push(['a notice (page colour on text colour)', c('paper'), c('ink'), 7]);
      // The stressed word of a title is large type. (In the plain looks it is the text colour itself.)
      if (looks.get(look.id)!['--em'] !== 'currentColor') {
        checks.push(['the stressed word of a title, on the page', c('em'), c('paper'), 3]);
        checks.push(['the stressed word of a title, on a panel', c('em'), c('card'), 3]);
      }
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
      // The dot or cross on a black key that is marked right or wrong.
      checks.push(['the dot on a black key marked right', c('paper'), c('good'), 3]);
      checks.push(['the cross on a black key marked wrong', c('paper'), c('bad'), 3]);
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

  it('has nothing in it that the app itself would call hard to read', () => {
    // The page on which a learner changes single colours measures them by the same rules (app/colours.ts).
    for (const look of LOOKS) {
      const palette = paletteOf(look.id);
      expect([look.id, faultsIn(palette)]).toEqual([look.id, []]);
      const tooClose = pairsOf(palette).filter((p) => contrast(p.front, p.ground) < p.least);
      expect([look.id, tooClose]).toEqual([look.id, []]);
    }
  });

  /** The share of the text's own colour in the quieter text of a coloured card, or in the groove of its bars. */
  const shareOf = (name: 'soft' | 'groove') =>
    Number(
      new RegExp(
        `--card-${name}: color-mix\\(in srgb, var\\(--card-ink\\) (\\d+)%, var\\(--tone\\)\\);`,
      ).exec(css)![1],
    ) / 100;

  for (const look of LOOKS) {
    it(`keeps the cards of the home page readable in ${look.name}`, () => {
      const c = (name: string) => colourOf(look.id, name);
      const cards: [string, string, string, string][] = [
        // The card, its colour, the text on it, what fills its bars.
        ['today', c('main'), c('main-ink'), c('main-gilt')],
        ['song', c('rust'), c('tone-ink'), c('tone-ink')],
        ['memory', c('sage'), c('tone-ink'), c('tone-ink')],
        ['time', c('slate'), c('tone-ink'), c('tone-ink')],
      ];
      const failed = cards
        .flatMap(([card, tone, ink, fill]): [string, string, string, number][] => {
          const groove = mix(ink, shareOf('groove'), tone);
          return [
            [`${card}: text`, ink, tone, 7],
            [`${card}: quieter text`, mix(ink, shareOf('soft'), tone), tone, 4.5],
            [`${card}: a bar beside its groove`, fill, groove, 3],
            [`${card}: a bar beside the card`, fill, tone, 3],
            [`${card}: the card on the page`, tone, c('paper'), 1.3],
          ];
        })
        .map(([what, a, b, least]) => ({ what, ratio: contrast(a, b), least }))
        .filter((check) => check.ratio < check.least)
        .map((check) => `${check.what}: ${check.ratio.toFixed(2)} (needs ${check.least})`);
      expect(failed).toEqual([]);
    });
  }

  it('keeps the names of the chords readable on their hills, also on the one that sounds', () => {
    const rule = (what: string, pattern: RegExp) => {
      const found = pattern.exec(css);
      if (!found) throw new Error(`No rule for ${what}`);
      return Number(found[1]) / 100;
    };
    const hill = rule(
      'a hill',
      /\.hill,[^{]*\{[^}]*color-mix\(in srgb, var\(--hill\) (\d+)%, var\(--card\)\)/,
    );
    const stripe = rule('its stripes', /color-mix\(in srgb, var\(--hill\) (\d+)%, transparent\)/);
    const sounds = rule(
      'the one that sounds',
      /\.hill\.sounds \{[^}]*color-mix\(in srgb, var\(--hill\) (\d+)%, var\(--card\)\)/,
    );
    const grey = rule(
      'one without a colour',
      /--hill: var\(--tone, color-mix\(in srgb, var\(--ink\) (\d+)%/,
    );
    const failed = LOOKS.flatMap((look) => {
      const c = (name: string) => colourOf(look.id, name);
      const tones = Object.fromEntries(
        ['gilt', 'sage', 'slate', 'rust'].map((name) => [name, c(name)]),
      );
      const without = mix(c('ink'), grey, c('card'));
      return [hill, sounds].flatMap((share) => {
        const plain = Object.entries(tones).map(([name, tone]) => [
          name,
          mix(tone, share, c('card')),
        ]);
        // Only these two have stripes: chords that lean on another one, and those from outside the key.
        const striped = Object.entries({ rust: tones.rust!, grey: without }).flatMap(
          ([name, tone]) => {
            const ground = mix(tone, share, c('card'));
            return [ground, mix(tone, stripe, ground)].map((under) => [`${name}, striped`, under]);
          },
        );
        return [...plain, ...striped].map(([name, under]) => ({
          what: `${look.id}: ${name} at ${share}`,
          ratio: contrast(c('ink'), under!),
        }));
      });
    }).filter(({ ratio }) => ratio < 4.5);
    expect(failed).toEqual([]);
  });

  it('draws the arrow of the main button in the colour of the word beside it', () => {
    // In gold it stood out on the dark button of a light look and was lost on the light button of a dark one.
    expect(css).toMatch(/button\.big::after \{[^}]*background: currentColor;/);
    const rules = [...css.matchAll(/([^{}]*button\.big::after[^{}]*)\{([^}]*)\}/g)];
    expect(rules.length).toBe(2);
    expect(rules.filter((rule) => /(^|\s)(color|opacity)\s*:/.test(rule[2]!))).toEqual([]);
    // The second one is for a device that sets all colours itself.
    expect(rules[1]![2]).toContain('ButtonText');
  });

  it('draws the mark on a filled black key in the page colour, which is what was measured', () => {
    const rule = /\.keys \.black\.mark::before,\s*\.keys \.black\.miss::before \{([^}]*)\}/.exec(
      css,
    );
    expect(rule?.[1]).toContain('color: var(--paper);');
    expect(css).toMatch(/\.keys \.black\.mark \{\s*background: var\(--good\);/);
    expect(css).toMatch(/\.keys \.black\.miss \{\s*background: var\(--bad\);/);
  });

  it('keeps a shape for every sign that right or wrong would otherwise give by colour alone', () => {
    // Each of these rules draws a shape. If one were deleted the colour would be the only sign left.
    const rules: [string, RegExp][] = [
      ['a tick on the right answer', /button\.choice\.right::after \{\s*content: '✓';/],
      ['a cross on the answer picked wrongly', /button\.choice\.wrong::after \{\s*content: '✗';/],
      ['a dot on the key that was meant', /\.keys \.mark::before \{\s*content: '●';/],
      ['a cross on the key played wrongly', /\.keys \.miss::before \{\s*content: '✗';/],
      [
        'a ring for a note far from the click',
        /\.timing-cell\.far \.timing-dot \{\s*background: transparent;\s*border: 2px solid var\(--warn\);/,
      ],
      [
        'a square for a wrong note',
        /\.timing-cell\.wrong \.timing-dot \{\s*background: var\(--bad\);\s*border-radius: 0;/,
      ],
      [
        'a dashed box for a note left out',
        /\.timing-cell\.missed \.timing-track \{\s*border-color: var\(--bad\);\s*border-style: dashed;/,
      ],
      ['a tick beside the chosen look', /\.theme-name::after \{\s*content: ' ✓';/],
    ];
    for (const [what, rule] of rules) expect([what, rule.test(css)]).toEqual([what, true]);
  });

  it('measures contrast the way the standard does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(mix('#000000', 0.5, '#ffffff')).toBe('#808080');
  });
});

describe('the typefaces that come with the app', () => {
  const faces = [...fontsCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);
  const families = [
    ...new Set(faces.map((face) => /font-family:\s*'([^']+)'/.exec(face)?.[1] ?? '')),
  ];

  it('are the three the folio looks are set in', () => {
    expect(families.sort()).toEqual(['Cormorant Garamond', 'DM Mono', 'Playfair Display']);
    for (const family of families) expect(css).toContain(`'${family}'`);
  });

  it('each come with the text of their licence, which the app serves', () => {
    for (const family of families) {
      const file = `../public/licences/${family.toLowerCase().replace(/ /g, '-')}-OFL.txt`;
      expect([family, existsSync(new URL(file, import.meta.url))]).toEqual([family, true]);
      expect(read(file)).toContain('SIL OPEN FONT LICENSE Version 1.1');
    }
  });

  it('are served by the app itself and never fetched from another site', () => {
    for (const face of faces) {
      const urls = [...face.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]!.replace(/['"]/g, ''));
      expect(urls.length).toBe(1);
      // A package path, which the build turns into a file of the app. Never an address.
      expect(urls[0]).toMatch(/^@fontsource(-variable)?\/[a-z-]+\/files\/[a-z0-9-]+\.woff2$/);
      // The page is shown at once in a fallback and redrawn when the typeface arrives.
      expect(face).toContain('font-display: swap');
    }
    expect(fontsCss).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    expect(indexHtml).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it('are not asked for a weight they lack: text in DM Mono is never bolder than medium', () => {
    // DM Mono comes in regular and medium. A faked bold is forbidden wherever the app is shown.
    for (const around of Object.values(aroundCss))
      expect(around).toMatch(/font-synthesis:\s*style;/);
    const weights = faces
      .filter((face) => face.includes("'DM Mono'"))
      .map((face) => /font-weight:\s*(\d+)/.exec(face)?.[1]);
    expect([...new Set(weights)].sort()).toEqual(['400', '500']);
    expect(looks.get('folio')!['--strong-weight']).toBe('500');
  });
});
