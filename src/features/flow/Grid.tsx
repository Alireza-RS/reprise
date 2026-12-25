// The grid: a row of slots for every bar. A slot with a syllable in it is
// filled, a stressed one has a bar over it, and a rhyme carries its letter.
// Nothing rests on colour alone.

import { useLayoutEffect, useRef } from 'preact/hooks';
import { uncover } from '../../app/host';
import {
  addAt,
  canMove,
  markAt,
  moveTo,
  removeAt,
  RHYMES,
  slotsIn,
  type Bars,
  type Rhyme,
  type Syllable,
} from '../../engine/flow/flow';
import { slotName } from '../../engine/flow/written';
import type { Part } from './Parts';

/** What a slot says when it is read out. */
function spoken(slot: number, cut: Bars['cut'], one: Syllable | undefined, word: string): string {
  const wide = slotsIn(cut);
  const where = `Bar ${Math.floor(slot / wide) + 1}, ${slotName(slot % wide, cut)}`;
  if (!one) return `${where}: empty`;
  return [
    `${where}: ${word || 'a syllable'}`,
    ...(one.stress ? ['stressed'] : []),
    ...(one.rhyme ? [`rhyme ${one.rhyme}`] : []),
  ].join(', ');
}

/** So near to its slot nobody can tell the difference, in milliseconds. */
const RIGHT_ON = 5;

/** How far from its slot a syllable was tapped, as a sentence. */
export function tappedAt(off: number): string {
  if (Math.abs(off) <= RIGHT_ON) return 'Tapped right on it.';
  return `Tapped ${Math.abs(off)} thousandths of a second ${off > 0 ? 'after' : 'before'} it.`;
}

export function Grid<T extends Bars>(props: {
  flow: T;
  /** The bars to show, where they are not all of them. */
  some?: Part | null;
  words: readonly string[];
  /** The slot that sounds now. */
  at: number | null;
  picked: number | null;
  onPick: (slot: number | null) => void;
  onChange: (next: T) => void;
}) {
  const { flow, words, at, picked, onPick, onChange } = props;
  const some = props.some ?? { from: 0, count: flow.bars };
  const box = useRef<HTMLDivElement>(null);
  /** The slot that should have the keyboard's focus as soon as it is picked. */
  const next = useRef<number | null>(null);
  const wide = slotsIn(flow.cut);
  const all = flow.bars * wide;
  const on = new Map(flow.syllables.map((one, i) => [one.slot, { one, word: words[i] ?? '' }]));
  const first = some.from * wide;
  const isShown = (slot: number) => slot >= first && slot < first + some.count * wide;
  /** The one slot that the tab key leads to. */
  const reachable =
    [picked ?? -1, ...on.keys()].find((slot) => slot >= 0 && isShown(slot)) ?? first;

  // Before the next key is pressed, however fast they come.
  useLayoutEffect(() => {
    if (next.current === null || next.current !== picked) return;
    next.current = null;
    box.current?.querySelector<HTMLElement>(`[data-slot="${picked}"]`)?.focus();
  }, [picked, flow]);

  const pick = (slot: number) => {
    if (!on.has(slot)) onChange(addAt(flow, slot));
    onPick(slot);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const slot = Number((event.target as HTMLElement).dataset.slot);
    if (!Number.isInteger(slot)) return;
    const has = on.has(slot);
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide, ArrowDown: wide }[event.key];
    const letter = event.key.toUpperCase();
    if (by !== undefined) {
      const to = slot + by;
      if (event.shiftKey) {
        if (!has || !canMove(flow, slot, to)) return;
        onChange(moveTo(flow, slot, to));
      } else if (to < 0 || to >= all) return;
      next.current = to;
      onPick(to);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!has) return;
      onChange(removeAt(flow, slot));
    } else if (has && letter === 'S')
      onChange(markAt(flow, slot, { stress: !on.get(slot)!.one.stress }));
    else if (has && (RHYMES as readonly string[]).includes(letter))
      onChange(markAt(flow, slot, { rhyme: other(on.get(slot)!.one, letter as Rhyme) }));
    else return;
    event.preventDefault();
  };

  return (
    <div
      class={`flow-grid cut-${flow.cut}`}
      ref={box}
      onKeyDown={onKeyDown}
      data-testid="flow-grid"
      data-slots={flow.syllables.map((one) => one.slot).join(' ')}
    >
      {Array.from({ length: some.count }, (_, i) => some.from + i).map((bar) => (
        <div class="flow-bar" role="group" aria-label={`Bar ${bar + 1}`} key={bar}>
          <span class="flow-bar-name" aria-hidden="true">
            {bar + 1}
          </span>
          <div class="flow-slots">
            {Array.from({ length: wide }, (_, i) => {
              const slot = bar * wide + i;
              const its = on.get(slot);
              const beat = i % flow.cut === 0;
              return (
                <button
                  type="button"
                  key={i}
                  class={[
                    'flow-slot',
                    its ? 'on' : '',
                    beat ? 'on-beat' : '',
                    its?.one.stress ? 'stress' : '',
                    its?.one.rhyme ? 'rhyme' : '',
                    slot === at ? 'now' : '',
                    slot === picked ? 'picked' : '',
                    its?.word ? 'word' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  tabIndex={slot === reachable ? 0 : -1}
                  aria-label={spoken(slot, flow.cut, its?.one, its?.word ?? '')}
                  aria-pressed={its !== undefined}
                  aria-current={slot === picked ? 'true' : undefined}
                  style={its?.word ? { '--letters': its.word.length } : undefined}
                  data-slot={slot}
                  data-testid={`slot-${slot}`}
                  onClick={() => pick(slot)}
                >
                  <span aria-hidden="true">
                    {its ? its.word || '●' : beat ? i / flow.cut + 1 : '·'}
                  </span>
                  {its?.one.rhyme && (
                    <b class="flow-letter" aria-hidden="true">
                      {its.one.rhyme}
                    </b>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The same letter once more takes the rhyme away. */
const other = (one: Syllable, letter: Rhyme) => (one.rhyme === letter ? null : letter);

/** What can be done with the syllable that is picked. */
export function Tools<T extends Bars>(props: {
  flow: T;
  picked: number | null;
  word: string;
  onPick: (slot: number | null) => void;
  onChange: (next: T) => void;
  undo: (() => void) | null;
}) {
  const { flow, picked, word, onPick, onChange, undo } = props;
  const box = useRef<HTMLDivElement>(null);
  const one = flow.syllables.find(({ slot }) => slot === picked);
  // On a small screen these buttons may come to lie over the slot that brought them up.
  useLayoutEffect(() => {
    const slot = box.current?.parentElement!.querySelector<HTMLElement>('.flow-slot.picked');
    if (slot) uncover(slot, box.current!);
  }, [picked]);
  if (!one && !undo) return null;
  const move = (by: number, words: string, id: string) => (
    <button
      type="button"
      disabled={!one || !canMove(flow, one.slot, one.slot + by)}
      onClick={() => {
        onChange(moveTo(flow, one!.slot, one!.slot + by));
        onPick(one!.slot + by);
      }}
      data-testid={id}
    >
      {words}
    </button>
  );
  return (
    <div class="flow-tools" role="group" aria-label="Change it" ref={box} data-testid="flow-tools">
      {one && (
        <>
          <p class="small" data-testid="flow-picked">
            {spoken(one.slot, flow.cut, one, word)}
            {one.off !== undefined && <span class="muted">. {tappedAt(one.off)}</span>}
          </p>
          <div class="row">
            {move(-1, 'Earlier', 'syllable-earlier')}
            {move(1, 'Later', 'syllable-later')}
            <button
              type="button"
              class={one.stress ? 'on' : ''}
              aria-pressed={one.stress === true}
              onClick={() => onChange(markAt(flow, one.slot, { stress: !one.stress }))}
              data-testid="syllable-stress"
            >
              Stressed
            </button>
            <span class="flow-rhymes" role="group" aria-label="Rhyme">
              <span class="small muted" aria-hidden="true">
                Rhyme
              </span>
              {RHYMES.map((letter) => (
                <button
                  type="button"
                  class={`chip${one.rhyme === letter ? ' on' : ''}`}
                  aria-pressed={one.rhyme === letter}
                  aria-label={`Rhyme ${letter}`}
                  onClick={() => onChange(markAt(flow, one.slot, { rhyme: other(one, letter) }))}
                  data-testid={`rhyme-${letter}`}
                >
                  {letter}
                </button>
              ))}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(removeAt(flow, one.slot));
                onPick(null);
              }}
              data-testid="syllable-remove"
            >
              Take it out
            </button>
          </div>
        </>
      )}
      {undo && (
        <button type="button" class="quiet" onClick={undo} data-testid="flow-undo">
          Undo the last change
        </button>
      )}
    </div>
  );
}
