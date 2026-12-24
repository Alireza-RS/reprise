// What stands in a piece of the page, as somebody would read it.

import type { ComponentChildren, VNode } from 'preact';

const isNode = (x: object): x is VNode<{ children?: ComponentChildren }> => 'type' in x;

/** The words in what a component gives back, without drawing it. */
export function wordsOf(children: ComponentChildren): string {
  const read = (x: ComponentChildren): string => {
    if (x === null || x === undefined || typeof x === 'boolean') return '';
    if (typeof x !== 'object') return String(x);
    if (Array.isArray(x)) return x.map(read).join('');
    if (!isNode(x)) return '';
    if (typeof x.type === 'function') {
      const draw = x.type as unknown as (props: unknown) => ComponentChildren;
      return read(draw(x.props));
    }
    return read(x.props.children);
  };
  return read(children).replace(/\s+/g, ' ').trim();
}
