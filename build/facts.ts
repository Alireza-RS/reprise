// What both builds (the web page and the Obsidian plugin) say about themselves.

import brand from '../brand.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };

export { brand };

export const version = pkg.version;
export const builtAt = new Date().toISOString();
// Set by GitHub Actions. A build made by hand has no commit to name.
export const commit = process.env.GITHUB_SHA ?? '';
// Where the code of this copy is kept. A copy built in someone's own fork names that fork.
export const source =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : brand.source;

/** The names the app's code reads these facts by. `shown` is the version the learner sees. */
export function facts(host: 'web' | 'obsidian', shown = version): Record<string, string> {
  return {
    __HOST__: JSON.stringify(host),
    __APP_VERSION__: JSON.stringify(shown),
    __BUILD_TIME__: JSON.stringify(builtAt),
    __BUILD_COMMIT__: JSON.stringify(commit),
    __SOURCE_URL__: JSON.stringify(source),
  };
}
