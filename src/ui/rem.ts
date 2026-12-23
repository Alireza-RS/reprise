/**
 * A length in the app's own type size, for a style written on an element. It
 * is not written as "2rem", because inside Obsidian that would be Obsidian's
 * type size. (The stylesheets say rem, and the plugin's build rewrites them.)
 */
export const rem = (count: number) => `calc(${count} * var(--rem))`;
