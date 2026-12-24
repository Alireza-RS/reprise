import { describe, expect, it } from 'vitest';
import type { Catalog } from '../src/engine/skills/catalog';
import { beneath, MOST_ASKED, Search, type Around } from '../src/engine/skills/search';
import type { Area, SkillDef } from '../src/engine/skills/types';

// Looking underneath a mistake, on a small tree made for it:
//
//            bars
//          /  |   \
//      find-C find-D find-E ... (and a lesson, and a long passage)
//        |      |      |
//      read-C read-D read-E
//        |
//      letters

const def = (id: string, area: Area, prereqs: string[] = [], seconds = 10): SkillDef =>
  ({ id, area, prereqs, seconds, title: id, drill: 'x', params: {} }) as unknown as SkillDef;
const TREE = new Map(
  [
    def('bars', 'song', ['find-C', 'find-D', 'find-E', 'find-F', 'lesson', 'other-bars', 'slow']),
    def('other-bars', 'song'),
    def('lesson', 'theory', ['deeper']),
    def('deeper', 'theory'),
    def('slow', 'rhythm', [], 90),
    def('find-C', 'keys', ['read-C']),
    def('find-D', 'keys', ['read-D']),
    def('find-E', 'keys', ['read-E']),
    def('find-F', 'keys', ['read-F']),
    def('read-C', 'reading', ['letters']),
    def('read-D', 'reading'),
    def('read-E', 'reading'),
    def('read-F', 'reading'),
    def('letters', 'reading'),
  ].map((d) => [d.id, d]),
);
const catalog = { get: (id: string) => TREE.get(id) ?? null } as unknown as Pick<Catalog, 'get'>;

/** How sure the app is of each thing. What is not named is known well. */
const around = (sure: Record<string, number> = {}, more: Partial<Around> = {}): Around => ({
  catalog,
  can: () => true,
  sureOf: (id) => sure[id] ?? 0.95,
  ...more,
});

/** Goes through a search. `missing` always goes wrong, and everything else goes right. */
function searched(of: string, missing: string[], input: Around) {
  const search = new Search(of, input);
  const asked: string[] = [];
  for (let next = search.next(); next !== null; next = search.next()) {
    asked.push(next);
    if (asked.length > 50) throw new Error('This search does not come to an end.');
    search.answer(!missing.includes(next));
  }
  return { asked, root: search.root, isWide: search.isWide, checked: search.checked };
}

describe('what lies beneath a skill', () => {
  it('is what it rests on, the least sure first, and three at most', () => {
    const sure = { 'find-C': 0.9, 'find-D': 0.3, 'find-E': 0.6, 'find-F': 0.8 };
    expect(beneath('bars', around(sure))).toEqual(['find-D', 'find-E', 'find-F']);
  });

  it('puts first what the wrong answers themselves point to', () => {
    const input = around({ 'find-D': 0.3 }, { suspects: ['find-F', 'read-E'] });
    expect(beneath('bars', input)).toEqual(['find-F', 'read-E', 'find-D']);
  });

  it('leaves out what is no quick question: other passages, long exercises, lessons', () => {
    const only = around({}, { can: (d) => !d.id.startsWith('find-') });
    expect(beneath('bars', only)).toEqual([]);
    // A lesson rests on lessons, though.
    expect(beneath('lesson', around())).toEqual(['deeper']);
  });

  it('asks nothing that cannot be done here, and nothing about itself', () => {
    const input = around({}, { can: (d) => d.id !== 'find-C', suspects: ['bars', 'no-such'] });
    expect(beneath('bars', input)).toEqual(['find-D', 'find-E', 'find-F']);
    expect(beneath('no-such', around())).toEqual([]);
  });
});

describe('the search', () => {
  it('finds nothing underneath when all of it holds: then it is the thing itself', () => {
    const { asked, root, checked } = searched('bars', [], around());
    expect(asked).toHaveLength(3);
    expect(root).toBe('bars');
    expect(checked.every((c) => c.verdict === 'holds' && c.is === 'beneath')).toBe(true);
  });

  it('goes on beneath what is missing, down to where nothing is any more', () => {
    const one = searched('bars', ['find-C'], around({ 'find-C': 0.2 }));
    // Asked twice before it is believed, then what lies under it.
    expect(one.asked).toEqual(['find-C', 'find-C', 'read-C']);
    expect(one.root).toBe('find-C');
    const deep = searched('bars', ['find-C', 'read-C'], around({ 'find-C': 0.2 }));
    expect(deep.asked).toEqual(['find-C', 'find-C', 'read-C', 'read-C', 'letters']);
    expect(deep.root).toBe('read-C');
    const bottom = searched('bars', ['find-C', 'read-C', 'letters'], around({ 'find-C': 0.2 }));
    expect(bottom.root).toBe('letters');
    expect(bottom.asked).toHaveLength(MOST_ASKED);
  });

  it('takes one wrong and one right answer for a slip', () => {
    const search = new Search('bars', around({ 'find-C': 0.2 }));
    expect(search.next()).toBe('find-C');
    search.answer(false);
    expect(search.next()).toBe('find-C');
    search.answer(true);
    expect(search.next()).toBe('find-D');
    expect(search.checked[0]).toEqual({
      skill: 'find-C',
      is: 'beneath',
      asked: 2,
      right: 1,
      verdict: 'holds',
    });
    expect(search.root).toBe('bars');
  });

  it('stops at the first thing that is missing, and does not ask about its neighbours', () => {
    const { asked, root } = searched('bars', ['find-D', 'find-E'], around({ 'find-D': 0.1 }));
    expect(asked).not.toContain('find-E');
    expect(root).toBe('find-D');
  });

  it('asks about others of the kind only when nothing beneath is missing', () => {
    const beside = ['find-D', 'find-E', 'find-F'];
    const alone = searched('find-C', [], around({}, { beside }));
    // What it rests on first, then two others at most.
    expect(alone.asked).toEqual(['read-C', 'find-D', 'find-E']);
    expect([alone.root, alone.isWide]).toEqual(['find-C', false]);
    const wide = searched('find-C', ['find-D'], around({}, { beside }));
    expect(wide.asked).toEqual(['read-C', 'find-D', 'find-D']);
    // Another of the same kind went wrong as well: it is not about this one, nor about that one.
    expect([wide.root, wide.isWide]).toEqual(['find-C', true]);
    expect(wide.checked.at(-1)).toMatchObject({ is: 'beside', verdict: 'missing' });
    const under = searched('find-C', ['read-C'], around({}, { beside }));
    expect(under.root).toBe('read-C');
    expect(under.asked).not.toContain('find-D');
  });

  it('never asks more than six questions, whatever happens', () => {
    const all = [...TREE.keys()];
    for (const of of all)
      for (let mask = 0; mask < 64; mask += 1) {
        const missing = all.filter((_, i) => (mask >> (i % 6)) & 1);
        // Only a note has others like it beside it.
        const like = ['find-', 'read-'].find((kind) => of.startsWith(kind));
        const beside = all.filter((id) => !!like && id.startsWith(like) && id !== of);
        const input = around({}, { beside });
        const { asked, root, checked } = searched(of, missing, input);
        expect(asked.length).toBeLessThanOrEqual(MOST_ASKED);
        // What it names was missing, and was asked about twice, or it is where it all began.
        if (root !== of) expect(missing).toContain(root);
        for (const c of checked) {
          if (c.verdict === 'missing') expect([c.asked, c.right]).toEqual([2, 0]);
          if (c.verdict === 'holds') expect(c.right).toBe(1);
        }
        expect(new Set(checked.map((c) => c.skill)).size).toBe(checked.length);
      }
  });

  it('asks six questions at most also where one gap lies under the next, and stops there', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f'];
    const deep = new Map(names.map((id, i) => [id, def(id, 'keys', names.slice(i + 1, i + 2))]));
    const input = around({}, { catalog: { get: (id: string) => deep.get(id) ?? null } });
    const { asked, root } = searched('a', names, input);
    expect(asked).toEqual(['b', 'b', 'c', 'c', 'd', 'd']);
    expect(root).toBe('d');
  });

  it('takes half a minute for a quick question, and nothing longer', () => {
    const of = (seconds: number) => {
      const two = new Map([
        ['top', def('top', 'keys', ['under'])],
        ['under', def('under', 'rhythm', [], seconds)],
      ]);
      return beneath('top', around({}, { catalog: { get: (id: string) => two.get(id) ?? null } }));
    };
    expect(of(30)).toEqual(['under']);
    expect(of(31)).toEqual([]);
  });

  it('does not ask again further down about what has just held', () => {
    // Both the top and the middle rest on the ground.
    const steep = new Map(
      [def('top', 'keys', ['middle', 'ground']), def('middle', 'keys', ['ground'])]
        .concat(def('ground', 'reading'))
        .map((d) => [d.id, d]),
    );
    const input = around(
      { ground: 0.2, middle: 0.5 },
      { catalog: { get: (id: string) => steep.get(id) ?? null } },
    );
    const { asked, root } = searched('top', ['middle'], input);
    expect(asked).toEqual(['ground', 'middle', 'middle']);
    expect(root).toBe('middle');
  });

  it('does not run in circles where two things name each other', () => {
    const round = new Map([
      ['a', def('a', 'keys', ['b'])],
      ['b', def('b', 'keys', ['a'])],
    ]);
    const input = around({}, { catalog: { get: (id: string) => round.get(id) ?? null } });
    const { asked, root } = searched('a', ['a', 'b'], input);
    expect(asked.length).toBeLessThanOrEqual(MOST_ASKED);
    expect(['a', 'b']).toContain(root);
  });

  it('takes no answer to a question it has not asked', () => {
    const search = new Search('letters', around());
    expect(search.next()).toBeNull();
    search.answer(false);
    expect(search.checked).toEqual([]);
    expect(search.root).toBe('letters');
  });
});
