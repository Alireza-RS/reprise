import { describe, expect, it } from 'vitest';
import { entriesToRemove, isRelease, tidy, type Entry } from '../scripts/tidy-deployments';

// The list under "Deployments" on GitHub. Removing an entry cannot be undone,
// so the rule is tested here, away from GitHub, including how it changes by
// itself once Version 1 is released.

let nextId = 100;
const entry = (version: string, minute: number, sha = `c${minute}`): Entry => ({
  id: nextId++,
  sha,
  createdAt: `2026-12-19T20:${String(minute).padStart(2, '0')}:00Z`,
  version,
});
const versions = (list: Entry[]) => list.map((e) => `${e.version}@${e.sha}`);
const left = (all: Entry[]) => {
  const gone = new Set(entriesToRemove(all).map((e) => e.id));
  return versions(all.filter((e) => !gone.has(e.id)));
};

describe('which versions count as released', () => {
  it('counts 1.0.0 and later, with nothing after the three numbers', () => {
    expect(['1.0.0', '1.2.3', '2.0.0', '10.4.1'].map(isRelease)).toEqual([true, true, true, true]);
    expect(
      ['0.1.0', '0.9.9', '1.0.0-rc.1', '1.1.0-dev', '1.0', '', 'v1.0.0'].map(isRelease),
    ).toEqual([false, false, false, false, false, false, false]);
  });
});

describe('the rule for the Deployments list', () => {
  it('removes nothing from an empty list or a list of one', () => {
    expect(entriesToRemove([])).toEqual([]);
    expect(entriesToRemove([entry('0.1.0', 1)])).toEqual([]);
  });

  it('keeps one entry, the newest, on the way to Version 1', () => {
    const all = [entry('0.1.0', 1), entry('0.1.0', 2), entry('0.2.0', 3), entry('0.2.0', 4)];
    expect(left(all)).toEqual(['0.2.0@c4']);
    expect(versions(entriesToRemove(all))).toEqual(['0.1.0@c1', '0.1.0@c2', '0.2.0@c3']);
  });

  it('does not depend on the order the entries arrive in', () => {
    const all = [entry('0.1.0', 3), entry('0.1.0', 1), entry('0.1.0', 2)];
    expect(left(all)).toEqual(['0.1.0@c3']);
  });

  it('leaves Version 1 alone in the list on the day it is released', () => {
    expect(left([entry('0.9.0', 1), entry('1.0.0', 2)])).toEqual(['1.0.0@c2']);
  });

  it('keeps Version 1 while later work is published, one entry for the work in progress', () => {
    const all = [entry('1.0.0', 1), entry('1.1.0-dev', 2), entry('1.1.0-dev', 3)];
    expect(left(all)).toEqual(['1.0.0@c1', '1.1.0-dev@c3']);
  });

  it('holds one entry for each released version', () => {
    const all = [
      entry('1.0.0', 1),
      entry('1.1.0-dev', 2),
      entry('1.1.0', 3),
      entry('1.2.0-dev', 4),
      entry('1.2.0', 5),
    ];
    expect(left(all)).toEqual(['1.0.0@c1', '1.1.0@c3', '1.2.0@c5']);
  });

  it('keeps only the last build of a version that was published twice', () => {
    const all = [entry('1.0.0', 1), entry('1.0.0', 2), entry('1.1.0', 3), entry('1.1.0', 4)];
    expect(left(all)).toEqual(['1.0.0@c2', '1.1.0@c4']);
  });

  it('does not treat a release candidate of Version 1 as Version 1', () => {
    expect(left([entry('0.9.0', 1), entry('1.0.0-rc.1', 2)])).toEqual(['1.0.0-rc.1@c2']);
    expect(left([entry('1.0.0-rc.1', 1), entry('1.0.0', 2)])).toEqual(['1.0.0@c2']);
  });

  it('refuses to decide when a version is not known', () => {
    expect(() => entriesToRemove([entry('1.0.0', 1), entry('', 2), entry('1.1.0', 3)])).toThrow(
      /not known/,
    );
  });
});

/** A stand-in for GitHub: a list of entries, the versions at each commit, and a log of what was asked. */
function fakeGitHub(entries: Entry[], options: { failVersionFor?: string } = {}) {
  let live = entries.map((e) => ({ id: e.id, sha: e.sha, created_at: e.createdAt }));
  const versionOf = new Map(entries.map((e) => [e.sha, e.version]));
  const calls: string[] = [];
  const inactive = new Set<number>();
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const send = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const path = url.pathname.replace('/repos/someone/app/', '');
    if (method !== 'GET') calls.push(`${method} ${path}`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret');
    if (method === 'GET' && path === 'deployments') {
      expect(url.searchParams.get('environment')).toBe('github-pages');
      const page = Number(url.searchParams.get('page'));
      return json(page === 1 ? live : []);
    }
    if (method === 'GET' && path === 'contents/package.json') {
      const ref = url.searchParams.get('ref')!;
      if (ref === options.failVersionFor) return json({ message: 'Not Found' }, 404);
      return json({
        content: Buffer.from(JSON.stringify({ version: versionOf.get(ref) })).toString('base64'),
      });
    }
    const status = /^deployments\/(\d+)\/statuses$/.exec(path);
    if (method === 'POST' && status) {
      expect(JSON.parse(String(init.body))).toEqual({ state: 'inactive' });
      inactive.add(Number(status[1]));
      return json({}, 201);
    }
    const one = /^deployments\/(\d+)$/.exec(path);
    if (method === 'DELETE' && one) {
      const id = Number(one[1]);
      // GitHub refuses to delete an entry that is still active.
      if (!inactive.has(id)) return json({ message: 'still active' }, 422);
      live = live.filter((item) => item.id !== id);
      return new Response(null, { status: 204 });
    }
    return json({ message: `unexpected ${method} ${path}` }, 500);
  }) as typeof fetch;
  return { send, calls, ids: () => live.map((item) => item.id) };
}

describe('tidying the list on GitHub', () => {
  const quiet = () => {};

  it('marks each older entry inactive, removes it, and checks what is left', async () => {
    const all = [entry('0.1.0', 1), entry('0.1.0', 2), entry('0.1.0', 3)];
    const hub = fakeGitHub(all);
    const result = await tidy({
      repo: 'someone/app',
      sha: 'c3',
      token: 'secret',
      fetch: hub.send,
      log: quiet,
    });
    expect(hub.calls).toEqual([
      `POST deployments/${all[0]!.id}/statuses`,
      `DELETE deployments/${all[0]!.id}`,
      `POST deployments/${all[1]!.id}/statuses`,
      `DELETE deployments/${all[1]!.id}`,
    ]);
    expect(hub.ids()).toEqual([all[2]!.id]);
    expect(versions(result.kept)).toEqual(['0.1.0@c3']);
    expect(result.removed).toHaveLength(2);
  });

  it('leaves the released versions in place after Version 1', async () => {
    const all = [entry('1.0.0', 1), entry('1.1.0-dev', 2), entry('1.1.0', 3)];
    const hub = fakeGitHub(all);
    await tidy({ repo: 'someone/app', sha: 'c3', token: 'secret', fetch: hub.send, log: quiet });
    expect(hub.ids()).toEqual([all[0]!.id, all[2]!.id]);
  });

  it('asks for nothing to be removed when there is a single entry', async () => {
    const hub = fakeGitHub([entry('0.1.0', 1)]);
    await tidy({ repo: 'someone/app', sha: 'c1', token: 'secret', fetch: hub.send, log: quiet });
    expect(hub.calls).toEqual([]);
  });

  it('removes nothing when the newest entry is not the one this run made', async () => {
    const hub = fakeGitHub([entry('0.1.0', 1), entry('0.1.0', 2)]);
    await expect(
      tidy({ repo: 'someone/app', sha: 'c1', token: 'secret', fetch: hub.send, log: quiet }),
    ).rejects.toThrow(/Nothing removed/);
    expect(hub.calls).toEqual([]);
    expect(hub.ids()).toHaveLength(2);
  });

  it('removes nothing when a version cannot be read', async () => {
    const hub = fakeGitHub([entry('0.1.0', 1), entry('0.1.0', 2)], { failVersionFor: 'c1' });
    await expect(
      tidy({ repo: 'someone/app', sha: 'c2', token: 'secret', fetch: hub.send, log: quiet }),
    ).rejects.toThrow(/404/);
    expect(hub.calls).toEqual([]);
    expect(hub.ids()).toHaveLength(2);
  });
});
