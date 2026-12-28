// The words over the notes in plain English. Under the notes stands a list of
// them, each meaning once, and the line of the words that have just come lights
// up while the piece plays. Words that are pressed in the notes say what they
// mean right there. Neither of the two takes any room from the notes.

import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { glossary } from '../app/glossary';
import { rowsOf, type Row } from '../engine/words/rows';
import type { Words } from './drawing';
import { More } from './More';

const LANGUAGES: Readonly<Record<string, string>> = {
  it: 'Italian',
  de: 'German',
  fr: 'French',
  ru: 'Russian',
  la: 'Latin',
};

/** So many meanings are seen at once, until somebody asks for all of them. */
const SOME = 6;
/** So many ways of writing the same thing are named. */
const WAYS = 5;
/** How near to some words a finger has to come, in pixels. */
const NEAR = 12;
/** Between the words and what is said of them, and from there to the edge of the window. */
const AIR = 8;

/** A meaning with its full stop. */
const sentence = (means: string) => (/[.?!…]$/.test(means) ? means : `${means}.`);

/** Words that somebody has pressed. What is said of them stays when the notes are turned meanwhile. */
interface Pressed {
  text: string;
  rows: Row[];
  /** Where they were on the screen. */
  at: DOMRect;
}

/** The words that were pressed, or that a finger just missed. */
function wordsAt(said: readonly Words[], { clientX: x, clientY: y }: MouseEvent) {
  let best: { index: number; at: DOMRect; far: number } | null = null;
  said.forEach(({ printed }, index) => {
    for (const node of printed) {
      const at = node.getBoundingClientRect();
      const far = Math.max(at.left - x, x - at.right, at.top - y, y - at.bottom, 0);
      if (far <= NEAR && (!best || far < best.far)) best = { index, at, far };
    }
  });
  return best as { index: number; at: DOMRect } | null;
}

/** What the words mean that were pressed: a small box beside them, over everything else, until something else is pressed. */
function Beside(props: { at: DOMRect; onEnd: () => void; children: ComponentChildren }) {
  const { at, onEnd, children } = props;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const page = el.ownerDocument;
    const { innerWidth, innerHeight } = page.defaultView!;
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    const left = at.left + (at.width - width) / 2;
    const above = at.top - height - AIR;
    el.style.left = `${Math.max(AIR, Math.min(innerWidth - width - AIR, left))}px`;
    el.style.top = `${above >= AIR ? above : Math.min(innerHeight - height - AIR, at.bottom + AIR)}px`;
    // The notes may be moved away under it.
    const end = () => el.hidePopover();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      end();
    };
    page.addEventListener('wheel', end, { capture: true, passive: true });
    page.addEventListener('touchmove', end, { capture: true, passive: true });
    page.addEventListener('keydown', onKey, true);
    return () => {
      page.removeEventListener('wheel', end, true);
      page.removeEventListener('touchmove', end, true);
      page.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return (
    <div
      ref={box}
      popover="auto"
      class="said-beside"
      onToggle={(event) => {
        if (event.newState === 'closed') onEnd();
      }}
      data-testid="said-beside"
    >
      {children}
    </div>
  );
}

/** What is told which notes light up. */
export type Telling = RefObject<((notes: ReadonlySet<Element>) => void) | null>;

export function Said(props: {
  said: readonly Words[];
  /** The box with the notes. */
  notes: HTMLElement | null;
  /** Whether there is room for a list under them. */
  isListed: boolean;
  isLit: boolean;
  telling: Telling;
}) {
  const { said, notes, isListed, isLit, telling } = props;
  const plain = glossary();
  const { rows, of, unknown } = useMemo(
    () =>
      plain
        ? rowsOf(
            said.map(({ text }) => text),
            plain,
          )
        : { rows: [], of: [], unknown: [] },
    [said, plain],
  );
  const [now, setNow] = useState<readonly number[]>([]);
  const [pressed, setPressed] = useState<Pressed | null>(null);
  const [isWhole, setIsWhole] = useState(false);

  useEffect(() => {
    if (!notes) return;
    const known = said.map((words, i) => (of[i]?.length ? words : { ...words, printed: [] }));
    for (const { printed } of known) for (const node of printed) node.classList.add('n-said');
    const press = (event: MouseEvent) => {
      const found = wordsAt(known, event);
      // (An old Obsidian cannot lay a box over everything else. The list says the same.)
      if (!found || !notes.showPopover) return;
      const { text } = known[found.index]!;
      setPressed({ text, rows: of[found.index]!.map((row) => rows[row]!), at: found.at });
    };
    notes.addEventListener('click', press);
    return () => notes.removeEventListener('click', press);
  }, [said, of, rows, notes]);

  // What has just come goes on until the next words come.
  useEffect(() => {
    setNow([]);
    telling.current = (lit) => {
      const next = said.flatMap((words, i) =>
        words.notes.some((note) => lit.has(note)) ? (of[i] ?? []) : [],
      );
      if (next.length > 0) setNow(next);
    };
    return () => {
      telling.current = null;
    };
  }, [said, of]);

  // A long list is turned like the pages of a book while the piece plays. The last of them is full, too.
  const page = Math.floor((now[0] ?? 0) / SOME) * SOME;
  const from = isLit && !isWhole ? Math.max(0, Math.min(page, rows.length - SOME)) : 0;
  const seen = isWhole ? rows : rows.slice(from, from + SOME);
  const list = useRef<HTMLElement>(null);
  /** For which notes the list keeps its height. Others have words of their own, or none. */
  const kept = useRef(said);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (!isLit || kept.current !== said) el.style.minHeight = '';
    if (isLit) el.style.minHeight = `${el.offsetHeight}px`;
    kept.current = said;
  }, [isLit, from, said]);

  const languages = new Set(rows.flatMap(({ language }) => language ?? []));
  const [only] = languages;
  const isOne = languages.size === 1 && LANGUAGES[only!] !== undefined;
  const inWhich = ({ language }: Row) =>
    language && LANGUAGES[language] ? (
      <span class="small muted"> ({LANGUAGES[language]})</span>
    ) : null;
  /** What the player does is said once, and not again beside the next word for the same. */
  const told = new Set<string>();
  const does = (row: Row) => {
    const fresh = row.does.filter((one) => !told.has(one));
    for (const one of fresh) told.add(one);
    return fresh.length > 0 ? <span class="muted"> {fresh.join(' ')}</span> : null;
  };

  return (
    <>
      {isListed && rows.length + unknown.length > 0 && (
        <section ref={list} class="said" aria-label="What the words mean" data-testid="said">
          <p class="small muted">
            {isOne ? `The ${LANGUAGES[only!]} words` : 'The words'} over the notes, in plain
            English:
          </p>
          <dl>
            {seen.map((row, i) => (
              <div key={row.means} class={isLit && now.includes(from + i) ? 'now' : ''}>
                <dt>
                  {row.words.slice(0, WAYS).join(', ')}
                  {row.words.length > WAYS ? ' …' : ''}
                </dt>{' '}
                <dd>
                  {sentence(row.means)}
                  {does(row)}
                  {!isOne && inWhich(row)}
                </dd>
              </div>
            ))}
          </dl>
          {rows.length > SOME && (
            <More onMore={() => setIsWhole(!isWhole)} isLess={isWhole} testId="said-all">
              {isWhole ? 'Show fewer words' : `Show all ${rows.length} words`}
            </More>
          )}
          {unknown.length > 0 && (isWhole || rows.length <= SOME) && (
            <p class="small muted">The app does not know: {unknown.join(', ')}</p>
          )}
        </section>
      )}
      {pressed && (
        <Beside
          key={`${pressed.at.x} ${pressed.at.y}`}
          at={pressed.at}
          onEnd={() => setPressed((one) => (one === pressed ? null : one))}
        >
          <p class="said-word">{pressed.text}</p>
          {pressed.rows.map((row) => (
            <p key={row.means}>
              {sentence(row.means)}
              {inWhich(row)}
              {row.does.length > 0 && <span class="muted"> {row.does.join(' ')}</span>}
            </p>
          ))}
        </Beside>
      )}
    </>
  );
}
