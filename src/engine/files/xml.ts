// Reads XML, the form in which notation programs save their pages: names in
// angle brackets, one inside the other. Only what those files need is here.
// What a file says about itself at the top (its "document type") is passed
// over, and nothing outside the file is ever asked for.

export interface Xml {
  name: string;
  attrs: Readonly<Record<string, string>>;
  children: Xml[];
  /** The words directly inside it, without those of its children. */
  text: string;
  /** How many letters of its parent's words stand before it. */
  at: number;
}

export class XmlError extends Error {
  override readonly name = 'XmlError';
}

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/** Turns "&amp;" and "&#233;" back into what they stand for. */
function plainText(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (!code.startsWith('#')) return NAMED[code] ?? whole;
    const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
}

const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function readAttributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, double, single] of text.matchAll(ATTRIBUTE))
    out[name!] = plainText(double ?? single ?? '');
  return out;
}

/** Where a tag ends: at the first ">" that is not part of a quoted value. */
function endOfTag(text: string, from: number): number {
  let quote = '';
  for (let i = from; i < text.length; i += 1) {
    const c = text[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return i;
  }
  throw new XmlError('The file is cut off in the middle.');
}

/** Where the note at the top about the document type ends. It may have a part in square brackets. */
function endOfDoctype(text: string, from: number): number {
  let depth = 0;
  let quote = '';
  for (let i = from; i < text.length; i += 1) {
    const c = text[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '[') depth += 1;
    else if (c === ']') depth -= 1;
    else if (c === '>' && depth <= 0) return i + 1;
  }
  throw new XmlError('The file is cut off in the middle.');
}

function after(text: string, what: string, from: number): number {
  const at = text.indexOf(what, from);
  if (at < 0) throw new XmlError('The file is cut off in the middle.');
  return at + what.length;
}

/** Reads a whole document and gives its outermost element. */
export function parseXml(text: string): Xml {
  const root: Xml = { name: '', attrs: {}, children: [], text: '', at: 0 };
  const open: Xml[] = [root];
  let at = 0;
  for (;;) {
    const tag = text.indexOf('<', at);
    const here = open.at(-1)!;
    const words = text.slice(at, tag < 0 ? undefined : tag);
    if (words.trim()) here.text += plainText(words);
    if (tag < 0) break;
    if (text.startsWith('<!--', tag)) at = after(text, '-->', tag);
    else if (text.startsWith('<![CDATA[', tag)) {
      at = after(text, ']]>', tag);
      here.text += text.slice(tag + 9, at - 3);
    } else if (text.startsWith('<?', tag)) at = after(text, '?>', tag);
    else if (text.startsWith('<!', tag)) at = endOfDoctype(text, tag);
    else if (text[tag + 1] === '/') {
      at = after(text, '>', tag);
      const name = text.slice(tag + 2, at - 1).trim();
      if (open.length < 2 || here.name !== name)
        throw new XmlError(`"${name}" is closed where it was not open.`);
      open.pop();
    } else {
      const end = endOfTag(text, tag);
      const isEmpty = text[end - 1] === '/';
      const inside = text.slice(tag + 1, isEmpty ? end - 1 : end);
      const name = /^[^\s/>]+/.exec(inside)?.[0] ?? '';
      if (!name) throw new XmlError('There is a "<" that begins nothing.');
      const node: Xml = {
        name,
        attrs: inside.length > name.length ? readAttributes(inside.slice(name.length)) : {},
        children: [],
        text: '',
        at: here.text.length,
      };
      here.children.push(node);
      if (!isEmpty) open.push(node);
      at = end + 1;
    }
  }
  if (open.length > 1) throw new XmlError(`"${open.at(-1)!.name}" is never closed.`);
  const [first] = root.children;
  if (!first) throw new XmlError('There is nothing in the file.');
  return first;
}

/** The first child of a name. */
export const child = (node: Xml | undefined, name: string): Xml | undefined =>
  node?.children.find((c) => c.name === name);

/** All children of a name. */
export const childrenOf = (node: Xml | undefined, name: string): Xml[] =>
  node?.children.filter((c) => c.name === name) ?? [];

/** The words of a child, or of a child of that, and so on. Empty when it is not there. */
export function textAt(node: Xml | undefined, ...path: string[]): string {
  let here = node;
  for (const name of path) here = child(here, name);
  return here?.text.trim() ?? '';
}

/** The number a child holds, or undefined. */
export function numberAt(node: Xml | undefined, ...path: string[]): number | undefined {
  const text = textAt(node, ...path);
  const value = Number(text);
  return text && Number.isFinite(value) ? value : undefined;
}

/**
 * The text of a file, whatever letters it was saved with. Marks at its very
 * beginning say so, or its first line does.
 */
export function decodeText(bytes: Uint8Array): string {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  if (a === 0x3c && b === 0) return new TextDecoder('utf-16le').decode(bytes);
  if (a === 0 && b === 0x3c) return new TextDecoder('utf-16be').decode(bytes);
  const head = String.fromCharCode(...bytes.subarray(0, 200));
  const named = /^\s*<\?xml[^>]*encoding\s*=\s*["']([\w-]+)["']/i.exec(head)?.[1];
  try {
    return new TextDecoder(named ?? 'utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Not what it says it is, or old: one letter to a byte always works.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
