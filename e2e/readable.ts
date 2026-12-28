// Measures whether what is on a page can be read, and what can be pressed also
// with the pointer on it. The colours are read from the browser, which has
// worked out what is really drawn.

import type { CDPSession, Locator, Page } from '@playwright/test';

/** Everything on a page that can be pressed, chosen or typed into. */
const PRESSABLE =
  'a[href], button, summary, select, textarea, input, label, [role=button], [role=radio], [role=tab], [role=switch], [role=option], [tabindex="0"]';

/** Puts the pointer on everything that can be pressed, or takes it off, as the browser's own tools do. */
export async function pointAtAll(tools: CDPSession, isOn: boolean): Promise<void> {
  const { root } = await tools.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await tools.send('DOM.querySelectorAll', {
    nodeId: root.nodeId,
    selector: PRESSABLE,
  });
  await Promise.all(
    nodeIds.map((nodeId) =>
      tools
        .send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: isOn ? ['hover'] : [] })
        // (Taken off the page in the meantime.)
        .catch(() => undefined),
    ),
  );
}

export async function openTools(page: Page): Promise<CDPSession> {
  const tools = await page.context().newCDPSession(page);
  await tools.send('DOM.enable');
  await tools.send('CSS.enable');
  // A colour that changes over a moment is measured where it ends.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  return tools;
}

/**
 * What cannot be read, in the parts of a box that are asked for: text that is closer than 4.5 to 1
 * to what is behind it (3 to 1 where it is large, for a picture, and for what is switched off).
 */
export function unreadable(box: Locator, parts = PRESSABLE): Promise<string[]> {
  return box.evaluate((root: HTMLElement, selector) => {
    type Colour = [number, number, number, number];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    const known = new Map<string, Colour>();
    const read = (colour: string): Colour => {
      const before = known.get(colour);
      if (before) return before;
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = '#000';
      pen.fillStyle = colour;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      const out: Colour = [r!, g!, b!, a! / 255];
      known.set(colour, out);
      return out;
    };
    const over = (top: Colour, below: Colour): Colour => {
      const a = top[3] + below[3] * (1 - top[3]);
      if (a === 0) return [0, 0, 0, 0];
      const mix = (i: 0 | 1 | 2) => (top[i] * top[3] + below[i] * below[3] * (1 - top[3])) / a;
      return [mix(0), mix(1), mix(2), a];
    };
    const light = ([r, g, b]: Colour) => {
      const [x, y, z] = [r, g, b].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const COLOURS = /(?:rgba?|hsla?|color|oklab|oklch|lab|lch)\([^()]*\)/g;
    /** The colours an element puts behind what is on it: one, or those a shading runs through. */
    const grounds = (el: Element): Colour[] => {
      const { backgroundColor, backgroundImage, backgroundRepeat, backgroundSize } =
        getComputedStyle(el);
      const own = read(backgroundColor);
      // (A small sign that is drawn once, as the arrow of a list is, stands beside the text and not behind it.)
      const isSign = backgroundRepeat.startsWith('no-repeat') && /^[\d.]+px/.test(backgroundSize);
      const shades =
        backgroundImage.includes('gradient(') && !isSign
          ? [...backgroundImage.matchAll(COLOURS)].map(([colour]) => over(read(colour), own))
          : [];
      return shades.length ? shades : [own];
    };
    /** What is seen at an element, with a colour drawn on it or without: everything above it in the page counts. */
    const seen = (chain: Element[], ground: Colour, ink: Colour | null): Colour => {
      let out: Colour = ink ? over(ink, ground) : ground;
      chain.forEach((el, i) => {
        if (i > 0) out = over(out, grounds(el)[0]!);
        out = [out[0], out[1], out[2], out[3] * Number(getComputedStyle(el).opacity)];
      });
      return over(out, [255, 255, 255, 1]);
    };
    /** (Inside Obsidian the app is in a box of its own, which hangs on an element of the page.) */
    const above = (el: Element): Element | null => {
      const { parentNode, parentElement } = el;
      return parentNode instanceof ShadowRoot ? parentNode.host : parentElement;
    };
    const contrast = (el: Element, colour: string) => {
      const chain: Element[] = [];
      for (let at: Element | null = el; at; at = above(at)) chain.push(at);
      return Math.min(
        ...grounds(el).map((ground) => {
          const [a, b] = [
            light(seen(chain, ground, read(colour))),
            light(seen(chain, ground, null)),
          ];
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }),
      );
    };
    const out = new Set<string>();
    for (const item of root.querySelectorAll<HTMLElement>(selector)) {
      if (!item.getClientRects().length || item.closest('[aria-hidden=true]')) continue;
      // Samples are drawn in looks and colours of their own.
      const theme = item.closest('[data-theme]');
      if (theme && theme !== root) continue;
      const isOff = item.matches(':disabled') || item.closest(':disabled') !== null;
      for (const el of [item, ...item.querySelectorAll('*')] as Element[]) {
        const { visibility, fontSize, fontWeight, color } = getComputedStyle(el);
        if (visibility === 'hidden' || !el.getClientRects().length) continue;
        if (el.closest('.unseen')) continue;
        const inPicture = el.closest('svg');
        const text = [...el.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent!.trim())
          .join(' ')
          .trim();
        const isField = el.matches(
          'input:not([type=range], [type=checkbox], [type=radio], [type=color], [type=file]), select, textarea',
        );
        const say = (ratio: number, least: number, what: string) => {
          if (ratio < least - 0.02)
            out.add(
              `${ratio.toFixed(2)} <${least} ${item.tagName.toLowerCase()}.${[...item.classList].join('.')}${isOff ? ' (off)' : ''} > ${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}: ${what.slice(0, 40)}`,
            );
        };
        if (inPicture) {
          // Of a drawn sign only its strongest part has to be clear.
          if (el !== inPicture) continue;
          const parts = [
            ...el.querySelectorAll('path, circle, rect, line, polyline, polygon, text, ellipse'),
          ];
          const colours = parts.flatMap((part) => {
            const style = getComputedStyle(part);
            return [style.fill, style.stroke].filter((c) => c !== 'none' && read(c)[3] > 0);
          });
          if (colours.length === 0) continue;
          say(Math.max(...colours.map((c) => contrast(el, c))), 3, 'a picture');
        } else if (text || isField) {
          const size = parseFloat(fontSize);
          const isLarge = size >= 24 || (size >= 18.6 && Number(fontWeight) >= 700);
          say(contrast(el, color), isOff || isLarge ? 3 : 4.5, text || 'a field');
        }
      }
    }
    return [...out];
  }, parts);
}
