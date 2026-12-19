// Keeps the list under "Deployments" on GitHub short. The workflow runs this
// after each publish: node scripts/tidy-deployments.ts
//
// Every publish adds an entry to that list. The rule for which entries stay:
//
//   1. The newest entry stays. It is the build that is live.
//   2. From Version 1 on, each released version keeps its last entry.
//      A released version is 1.0.0 or later with nothing after the three
//      numbers: 1.0.0 and 1.2.3 are releases, 0.9.0 and 1.1.0-dev are not.
//   3. Every other entry is removed.
//
// So while the app is still on its way to Version 1 the list holds one entry,
// and afterwards it holds one entry for each version that was released, plus
// the build in progress when there is one. Nothing has to be switched over when
// Version 1 arrives: the version number in package.json does it.
//
// Removing an entry removes a line of history. It does not touch the published
// site, which always serves the newest build.

import { fileURLToPath } from 'node:url';

export interface Entry {
  id: number;
  /** The commit the entry was published from. */
  sha: string;
  /** When it was made, as GitHub gives it (ISO 8601, so plain text order is time order). */
  createdAt: string;
  /** The version in package.json at that commit. */
  version: string;
}

/** True for a released version: 1.0.0 or later, with nothing after the three numbers. */
export function isRelease(version: string): boolean {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return parts !== null && Number(parts[1]) >= 1;
}

const oldestFirst = (a: Entry, b: Entry) =>
  a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id - b.id;

/** The entries the rule above removes, oldest first. Throws when an entry has no version. */
export function entriesToRemove(entries: readonly Entry[]): Entry[] {
  const sorted = [...entries].sort(oldestFirst);
  const newest = sorted.at(-1);
  if (!newest) return [];
  const keep = new Set<number>([newest.id]);
  const lastOfRelease = new Map<string, Entry>();
  for (const entry of sorted) {
    if (!entry.version)
      throw new Error(`The version of the entry for commit ${entry.sha} is not known.`);
    if (isRelease(entry.version)) lastOfRelease.set(entry.version, entry);
  }
  for (const entry of lastOfRelease.values()) keep.add(entry.id);
  return sorted.filter((entry) => !keep.has(entry.id));
}

export interface TidyOptions {
  /** owner/name */
  repo: string;
  /** The commit this run published. The newest entry has to be for it. */
  sha: string;
  token: string;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

interface RawDeployment {
  id: number;
  sha: string;
  created_at: string;
}

/**
 * Applies the rule to the repository's Pages entries. Returns what it kept and
 * removed. Nothing is removed unless the whole list was read and understood.
 */
export async function tidy(options: TidyOptions): Promise<{ kept: Entry[]; removed: Entry[] }> {
  const { repo, sha, token } = options;
  const send = options.fetch ?? fetch;
  const log = options.log ?? ((line: string) => console.log(line));

  const api = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const response = await send(`https://api.github.com/repos/${repo}/${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'tidy-deployments',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(
        `${init.method ?? 'GET'} ${path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
      );
    }
    return response;
  };

  const list = async (): Promise<RawDeployment[]> => {
    const all: RawDeployment[] = [];
    for (let page = 1; ; page += 1) {
      const batch = (await (
        await api(`deployments?environment=github-pages&per_page=100&page=${page}`)
      ).json()) as RawDeployment[];
      all.push(...batch);
      if (batch.length < 100) return all;
    }
  };

  const versions = new Map<string, string>();
  const versionAt = async (commit: string): Promise<string> => {
    const known = versions.get(commit);
    if (known !== undefined) return known;
    const file = (await (await api(`contents/package.json?ref=${commit}`)).json()) as {
      content: string;
    };
    const version = String(
      (JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')) as { version?: unknown })
        .version ?? '',
    );
    if (!version) throw new Error(`package.json at commit ${commit} names no version.`);
    versions.set(commit, version);
    return version;
  };

  const raw = await list();
  const entries: Entry[] = [];
  for (const item of raw) {
    entries.push({
      id: item.id,
      sha: item.sha,
      createdAt: item.created_at,
      version: await versionAt(item.sha),
    });
  }
  entries.sort(oldestFirst);
  log(`Entries found: ${entries.length}`);
  const newest = entries.at(-1);
  if (!newest) return { kept: [], removed: [] };
  // If the newest entry is not the one this run made, the list is not what
  // this step expects, and nothing is removed.
  if (newest.sha !== sha) {
    throw new Error(
      `The newest entry is for commit ${newest.sha}, not this run's ${sha}. Nothing removed.`,
    );
  }

  const removed = entriesToRemove(entries);
  const gone = new Set(removed.map((entry) => entry.id));
  const kept = entries.filter((entry) => !gone.has(entry.id));
  for (const entry of removed) {
    // An entry can be removed only once it is inactive. Publishing a newer one
    // has marked the older ones inactive; this makes sure.
    await api(`deployments/${entry.id}/statuses`, {
      method: 'POST',
      body: JSON.stringify({ state: 'inactive' }),
    });
    await api(`deployments/${entry.id}`, { method: 'DELETE' });
    log(
      `Removed: version ${entry.version}, commit ${entry.sha.slice(0, 7)}, made ${entry.createdAt}`,
    );
  }
  for (const entry of kept) {
    log(
      `Kept:    version ${entry.version}, commit ${entry.sha.slice(0, 7)}, made ${entry.createdAt}${
        entry.id === newest.id ? ' (live)' : ''
      }`,
    );
  }

  // Look again: the list must now be exactly what was meant to stay.
  const left = (await list()).map((item) => item.id).sort((a, b) => a - b);
  const meant = kept.map((entry) => entry.id).sort((a, b) => a - b);
  if (left.join(',') !== meant.join(',')) {
    throw new Error(`The list now holds entries ${left.join(', ')}; expected ${meant.join(', ')}.`);
  }
  log(`Entries left: ${left.length}`);
  return { kept, removed };
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  const sha = process.env.GITHUB_SHA ?? '';
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? '';
  if (!repo || !sha || !token) {
    console.error('GITHUB_REPOSITORY, GITHUB_SHA and GH_TOKEN are needed.');
    process.exit(2);
  }
  tidy({ repo, sha, token }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
