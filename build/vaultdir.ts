// Which folder of a vault the plugin is built into, and when to refuse.

/** The path from the environment or, failing that, from the first line of .vault-plugin-dir. Null when neither names one. */
export function pluginDirFrom(fromEnv: string | undefined, fileText: string | null): string | null {
  const clean = (line: string) =>
    line
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .trim();
  const env = clean(fromEnv ?? '');
  if (env) return env;
  const line = clean((fileText ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '');
  return line || null;
}

/**
 * Why the plugin must not be written to this folder, or null when it may be.
 * `manifestThere` is the text of the manifest.json already in the folder: it
 * says whose folder it is. A path copied from another plugin's set-up would
 * otherwise replace that plugin with this one.
 */
export function refusal(
  dir: string | null,
  id: string,
  manifestThere: string | null,
): string | null {
  if (!dir)
    return 'Write the path of your vault’s plugin folder, ending in .obsidian/plugins/reprise, on the first line of the file .vault-plugin-dir, or set REPRISE_PLUGIN_DIR.';
  if (manifestThere !== null) {
    let theirs: unknown;
    try {
      theirs = (JSON.parse(manifestThere) as { id?: unknown }).id;
    } catch {
      theirs = undefined;
    }
    if (theirs !== id)
      return `The folder ${dir} belongs to another plugin (${String(theirs ?? 'its manifest cannot be read')}). Nothing was written. The path should end in the plugin’s own folder: ${id}.`;
  }
  const last = dir.split(/[\\/]/).filter(Boolean).pop();
  if (last !== id)
    return `The path should end in the plugin’s own folder, ${id}, and it ends in ${String(last)}. Nothing was written.`;
  return null;
}
