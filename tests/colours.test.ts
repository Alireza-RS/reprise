import { describe, expect, it } from 'vitest';
import {
  ADDED_NAMES,
  allMended,
  asOwnColours,
  CARD_GROOVE,
  CARD_SOFT,
  COLOUR_NAMES,
  contrast,
  dressed,
  faultsIn,
  FOLLOWS,
  lyingOn,
  mended,
  mixed,
  paintNamed,
  PAINTS,
  toHex,
  withColour,
  type Palette,
  litUp,
  areFarApart,
} from '../src/app/colours';
import { LOOKS, type Look } from '../src/app/looks';
import { looks, looksCss, paletteOf } from './helpers/looks';

// A learner's own colours: what is made of them, and that nothing they choose
// is left hard to read without a word.

const paints = PAINTS.flatMap((group) => group.paints);
const everyLook = LOOKS.map((look) => [look.name, look, paletteOf(look.id)] as const);
const wearing = (look: Look, own: Palette) => dressed(paletteOf(look.id), look.family, own);

/** The same row of numbers from 0 to 1 every time. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
const anyColour = (roll: () => number) =>
  `#${[0, 0, 0]
    .map(() =>
      Math.floor(roll() * 256)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

describe('reading colours', () => {
  it('takes what a learner may type or paste, and nothing it would have to guess at', () => {
    for (const text of ['#1a1208', '1A1208', ' #1A1208 ', 'rgb(26, 18, 8)', 'rgb(26 18 8)'])
      expect([text, toHex(text)]).toEqual([text, '#1a1208']);
    expect(toHex('#fc0')).toBe('#ffcc00');
    expect(toHex('fc0')).toBe('#ffcc00');
    for (const text of [
      '',
      '#',
      '12345',
      '#12345g',
      'gold',
      'rgb(1, 2)',
      '#1a120880',
      'rgba(1,2,3,0.5)',
    ])
      expect([text, toHex(text)]).toEqual([text, null]);
  });

  it('sees through a colour that is not solid, whichever way it is written', () => {
    // The stylesheet says rgba(), and a finished build shortens that to eight figures.
    expect(lyingOn('rgba(26, 18, 8, 0.42)', '#f5f0e8')).toBe('#99938a');
    expect(lyingOn('#1a12086b', '#f5f0e8')).toBe('#99938a');
    expect(lyingOn('rgb(0 0 0 / 50%)', '#ffffff')).toBe('#808080');
    expect(lyingOn('#0008', '#ffffff')).toBe('#777777');
    expect(lyingOn('transparent', '#123456')).toBe('#123456');
    expect(lyingOn('#abcdef', '#123456')).toBe('#abcdef');
  });

  it('measures contrast as the web’s rules for readable text do', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#123456', '#123456')).toBe(1);
    // The grey that is known for just passing on white, and the next one, which does not.
    expect(contrast('#767676', '#ffffff')).toBeGreaterThan(4.5);
    expect(contrast('#777777', '#ffffff')).toBeLessThan(4.5);
  });
});

describe('the colours that can be changed', () => {
  it('are named and explained, each once', () => {
    expect(paints).toHaveLength(17);
    expect(new Set(paints.map((p) => p.id)).size).toBe(17);
    expect(new Set(paints.map((p) => p.name)).size).toBe(17);
    for (const { id, text } of paints) {
      expect(text, id).toMatch(/^[A-Z].*\.$/);
      expect(paintNamed(id).id).toBe(id);
    }
  });

  it('and those that follow from them are all the colours the stylesheet names', () => {
    const isColour = (value: string) => /^(#|rgba?\(|transparent$|currentColor$)/.test(value);
    const names = new Set(
      [...looks].flatMap(([id, values]) =>
        Object.keys(values)
          .filter((name) => name.startsWith('--') && isColour(colourValue(id, name)))
          // (The ground of a button is a matter of its shape: raised, or an outline alone.)
          .filter((name) => name !== '--btn-bg')
          .map((name) => name.slice(2)),
      ),
    );
    expect([...names].sort()).toEqual([...COLOUR_NAMES].sort());
  });

  /** What a name stands for in the end. Names of type and shape stand for no colour. */
  function colourValue(id: string, name: string): string {
    const value = looks.get(id)![name]!;
    const ref = /^var\((--[a-z-]+)\)$/.exec(value)?.[1];
    // A name for one use that only repeats another (the ground of a button) is not a colour of its own.
    if (ref)
      return ['--primary', '--primary-ink', '--em', '--gilt'].includes(name)
        ? colourValue(id, ref)
        : '';
    return value;
  }

  it('have a main button that can be read under the pointer, and is seen to change there', () => {
    for (const { id } of LOOKS) {
      const palette = paletteOf(id);
      const [button, words, lit] = ['primary', 'primary-ink', 'primary-lit'].map(
        (n) => palette[n]!,
      );
      expect([id, lit]).toEqual([id, litUp(button!, words!)]);
      expect(contrast(words!, lit!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(button!, lit!)).toBeGreaterThan(1.2);
    }
  });

  it('go together the way the stylesheet has them go together', () => {
    for (const { id, family } of LOOKS) {
      const values = looks.get(id)!;
      for (const [name, leader] of Object.entries(FOLLOWS[family]))
        if (family === 'plain')
          expect([id, name, values[`--${name}`]]).toEqual([id, name, `var(--${leader})`]);
      // The gold of a title is the accent itself in one of the two, and its lighter brother in the other.
      if (family === 'folio')
        expect(contrast(values['--em']!, values['--accent']!)).toBeLessThan(1.25);
    }
    const share = (name: string) =>
      Number(
        new RegExp(`--card-${name}: color-mix\\(in srgb, var\\(--card-ink\\) (\\d+)%`).exec(
          looksCss,
        )![1],
      ) / 100;
    expect([CARD_SOFT, CARD_GROOVE]).toEqual([share('soft'), share('groove')]);
  });
});

describe.each(everyLook)('%s with colours of one’s own', (_name, look, palette) => {
  it('stays exactly as it was where nothing was changed', () => {
    expect(wearing(look, {})).toEqual(palette);
    // A colour set to what it is anyway changes nothing either.
    for (const { id } of paints)
      if (toHex(palette[id]!)) expect(wearing(look, { [id]: palette[id]! })).toEqual(palette);
  });

  it('shows the colour that was chosen, and changes no other that could be chosen by itself', () => {
    const follow = FOLLOWS[look.family];
    for (const { id } of paints) {
      const now = wearing(look, { [id]: '#4488aa' });
      expect(now[id]).toBe('#4488aa');
      for (const other of paints.map((p) => p.id)) {
        // Outlines are made of the text's colour, and go along with the page and the panels too.
        const goesAlong =
          follow[other] === id || (other === 'edge' && ['paper', 'card', 'ink'].includes(id));
        if (other !== id && !goesAlong)
          expect([id, other, now[other]]).toEqual([id, other, palette[other]]);
      }
    }
  });

  it('keeps the words readable on anything that is filled with a colour, whatever that colour is', () => {
    const roll = dice(LOOKS.indexOf(look) + 1);
    const written = [
      ['accent', 'accent-ink'],
      ['primary', 'primary-ink'],
      ['main', 'main-ink'],
      ['rust', 'rust-ink'],
      ['sage', 'sage-ink'],
      ['slate', 'slate-ink'],
      ['key-white', 'key-ink'],
      ['key-black', 'key-black-ink'],
    ] as const;
    for (let i = 0; i < 150; i += 1)
      for (const [ground, words] of written) {
        const colour = anyColour(roll);
        const all = wearing(look, { [ground]: colour });
        const ink = all[words] ?? all['tone-ink']!;
        expect([ground, colour, contrast(ink, colour) >= 4.5]).toEqual([ground, colour, true]);
        // And the look's own words stay for as long as they can be read.
        const own = palette[words] ?? palette['tone-ink']!;
        if (contrast(own, colour) >= 4.5)
          expect([ground, colour, ink]).toEqual([ground, colour, own]);
      }
  });

  it('says so when something is hard to read, and offers the nearest shade that is not', () => {
    const roll = dice(100 + LOOKS.indexOf(look));
    let offered = 0;
    let none = 0;
    for (let i = 0; i < 2; i += 1)
      for (const { id } of paints) {
        const own = { [id]: anyColour(roll) };
        const fault = faultsIn(wearing(look, own)).find((f) => f.paint === id);
        if (!fault) continue;
        expect(fault.is).toBeLessThan(fault.least);
        expect(fault.says).toMatch(/^[A-Z].*\.$/);
        const colour = mended(palette, look.family, own, id);
        const isFine = (c: string) =>
          !faultsIn(wearing(look, { ...own, [id]: c })).some((f) => f.paint === id);
        if (colour === null) {
          none += 1;
          // Then no grey is fine either, from black to white.
          for (let grey = 0; grey <= 255; grey += 5)
            expect([id, own, isFine(`#${grey.toString(16).padStart(2, '0').repeat(3)}`)]).toEqual([
              id,
              own,
              false,
            ]);
          continue;
        }
        offered += 1;
        expect([id, own, colour, isFine(colour)]).toEqual([id, own, colour, true]);
      }
    expect(offered).toBeGreaterThan(4);
    // Whatever one colour is made in a look that is otherwise as it came, there is a way out.
    expect(none).toBe(0);
  });

  it('is put right by one button, however many colours are hard to read', () => {
    const ground = palette.paper!;
    const lost = {
      ink: ground,
      muted: ground,
      link: ground,
      good: ground,
      bad: ground,
      edge: ground,
      primary: ground,
    };
    const faults = faultsIn(wearing(look, lost)).map((f) => f.paint);
    expect(faults).toEqual(expect.arrayContaining(Object.keys(lost)));
    const mendedAll = allMended(palette, look.family, lost);
    expect(faultsIn(wearing(look, mendedAll))).toEqual([]);
    // Page and panels are not touched: they were not chosen badly.
    expect(Object.keys(mendedAll)).not.toEqual(expect.arrayContaining(['paper']));
  });

  it('takes the panels along with a page that was turned from light to dark, or the other way round', () => {
    const turned = look.scheme === 'dark' ? '#f4f1ea' : '#20242c';
    for (const [chosen, other] of [
      ['paper', 'card'],
      ['card', 'paper'],
    ] as const) {
      const own = { [chosen]: turned };
      expect(areFarApart(wearing(look, own))).toBe(true);
      const mendedAll = allMended(palette, look.family, own);
      expect(mendedAll[chosen]).toBe(turned);
      expect(mendedAll[other]).not.toBe(turned);
      expect(contrast(mendedAll[other]!, turned)).toBeLessThan(1.6);
      expect(faultsIn(wearing(look, mendedAll))).toEqual([]);
    }
    expect(areFarApart(palette)).toBe(false);
  });

  it('asks for the page and the panels to be made alike where no text can be read on both', () => {
    const own = { paper: '#333333', card: '#cccccc' };
    expect(areFarApart(own)).toBe(true);
    const faults = faultsIn(wearing(look, own)).map((f) => f.paint);
    expect(faults).toContain('ink');
    expect(mended(palette, look.family, own, 'ink')).toBeNull();
    expect(allMended(palette, look.family, own)).toMatchObject(own);
  });
});

describe('the shade that is offered', () => {
  const folio = LOOKS.find((look) => look.id === 'folio')!;
  const palette = paletteOf('folio');

  it('is the same colour, only lighter or darker, and no further from it than it has to be', () => {
    const pink = '#ff9bc2';
    const offer = mended(palette, 'folio', { link: pink }, 'link')!;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(offer.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
    // Still a pink: red the strongest, green the weakest.
    expect(r).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(g);
    // Just readable on the darkest ground it is seen on. A shade nearer to the first would not be.
    const onField = contrast(offer, wearing(folio, {}).soft!);
    expect(onField).toBeGreaterThanOrEqual(4.5);
    expect(onField).toBeLessThan(4.75);
  });

  it('is the colour itself where that is not hard to read', () => {
    expect(mended(palette, 'folio', { link: '#103080' }, 'link')).toBe('#103080');
  });

  it('makes outlines visible, which are allowed to be fainter than text', () => {
    const faint = wearing(folio, { edge: '#ece6da' });
    expect(faultsIn(faint).map((f) => f.paint)).toEqual(['edge']);
    const offer = mended(palette, 'folio', { edge: '#ece6da' }, 'edge')!;
    expect(contrast(offer, palette.card!)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(offer, palette.card!)).toBeLessThan(1.6);
  });
});

describe('what follows from a colour', () => {
  const folio = LOOKS.find((look) => look.id === 'folio')!;

  it('the hairlines and outlines are drawn in the text’s colour once the page or the text has another', () => {
    const night = wearing(folio, { paper: '#101820', card: '#182430', ink: '#e8eef4' });
    expect(night.line).toBe('rgba(232, 238, 244, 0.13)');
    expect(night.edge).toBe('rgba(232, 238, 244, 0.42)');
    // A chosen outline is left alone.
    expect(wearing(folio, { ink: '#000000', edge: '#336699' }).edge).toBe('#336699');
  });

  it('a field moves with the panels, by as much and in the same direction', () => {
    const before = paletteOf('folio');
    const now = wearing(folio, { card: '#dce6ed' });
    expect(now.soft).not.toBe(before.soft);
    // Still a little darker than the panel, as it was.
    expect(contrast(now.soft!, now.card!)).toBeGreaterThan(1.05);
    expect(contrast(now.soft!, now.card!)).toBeLessThan(1.25);
  });

  it('the bars on the first card are seen on it whatever its colour is', () => {
    const roll = dice(7);
    for (const look of LOOKS)
      for (let i = 0; i < 60; i += 1) {
        const all = wearing(look, { main: anyColour(roll) });
        const groove = mixed(all['main-ink']!, CARD_GROOVE, all.main!);
        const seen = contrast(all['main-gilt']!, groove);
        if (seen >= 3) continue;
        // On a few colours nothing is that clear. Then it is what comes nearest, and that is said.
        for (const other of [paletteOf(look.id)['main-gilt']!, all.accent!, all['main-ink']!])
          expect([all.main, contrast(other, groove) <= seen]).toEqual([all.main, true]);
        expect([all.main, faultsIn(all).map((f) => f.paint)]).toEqual([all.main, ['main']]);
      }
  });

  it('one card’s words can turn without the words on the others', () => {
    const all = wearing(folio, { sage: '#cfe8c8' });
    expect(contrast(all['sage-ink']!, '#cfe8c8')).toBeGreaterThanOrEqual(4.5);
    expect(all['tone-ink']).toBe(paletteOf('folio')['tone-ink']);
    expect(ADDED_NAMES.filter((name) => name in all)).toEqual(['sage-ink']);
  });
});

describe('what is stored', () => {
  it('is only what is a colour, in one order, and in one way of writing', () => {
    const kept = asOwnColours({
      nocturne: { paper: '#101010' },
      folio: { ink: '#AABBCC', card: 'red', edge: 7, accent: '#12345', bad: '#00000080' },
      ember: {},
      paper: 'blue',
      daylight: null,
    });
    expect(JSON.stringify(kept)).toBe('{"folio":{"ink":"#aabbcc"},"nocturne":{"paper":"#101010"}}');
    for (const nothing of [null, undefined, 7, 'x', [], [1]])
      expect(asOwnColours(nothing)).toEqual({});
    // The same choice made in another order reads the same, so nothing seems to have changed.
    const one = withColour(withColour({}, 'folio', 'ink', '#000000'), 'folio', 'bad', '#ff0000');
    const other = withColour(withColour({}, 'folio', 'bad', '#ff0000'), 'folio', 'ink', '#000000');
    expect(JSON.stringify(one)).toBe(JSON.stringify(other));
  });

  it('keeps names of looks and colours it does not know: a newer version may have put them there', () => {
    const theirs = { aurora: { paper: '#101010' }, folio: { frame: '#202020' } };
    expect(asOwnColours(theirs)).toEqual(theirs);
    expect(withColour(theirs, 'folio', 'ink', '#000000')).toEqual({
      aurora: { paper: '#101010' },
      folio: { frame: '#202020', ink: '#000000' },
    });
  });

  it('gives a colour back to its look without a trace', () => {
    const own = withColour({}, 'folio', 'ink', '#000000');
    expect(own).toEqual({ folio: { ink: '#000000' } });
    expect(withColour(own, 'folio', 'ink', null)).toEqual({});
    expect(withColour(own, 'folio', 'paper', null)).toEqual(own);
  });
});
