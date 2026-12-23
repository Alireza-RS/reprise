/**
 * The app's stylesheet is written for a web page of its own, where 1rem is the
 * page's type size and 100dvh and 100vw are the window. In a tab of Obsidian
 * those would mean Obsidian's type size and Obsidian's window, so each is
 * replaced by the same measure of the app's own box: --rem and the container
 * units (box.css sets both up).
 */
export function fitToBox(css: string): string {
  return css
    .replace(/(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))rem\b/g, 'calc($1 * var(--rem))')
    .replace(/(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))d?vh\b/g, '$1cqh')
    .replace(/(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))d?vw\b/g, '$1cqw');
}
