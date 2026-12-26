// Where flows are kept: each is a document of its own in the learner's record.

import { useEffect, useRef, useState } from 'preact/hooks';
import { docsVersion, now, putDoc, store } from '../../app/state';
import { whenLeaving } from '../../app/vault';
import { EXAMPLE, EXAMPLE_ID } from '../../content/flows';
import type { Flow } from '../../engine/flow/flow';

export const FLOWS = 'flow';

/** How long after the last letter typed words are kept, in milliseconds. */
const KEEP_AFTER = 700;
/** How many changes can be taken back. */
const MOST_BACK = 60;

export const newFlowId = () => now().getTime().toString(36);

export const keepFlow = (id: string, flow: Flow) => putDoc<Flow>(FLOWS, id, flow);

export async function dropFlow(id: string): Promise<void> {
  await store.deleteDoc(FLOWS, id);
  docsVersion.value += 1;
}

/**
 * A flow by its name. The example is there without having been kept, until it
 * is changed. A copy of it that was kept before it had a beat of its own
 * plays over that beat as well.
 */
export async function openFlow(id: string): Promise<Flow | null> {
  const kept = await store.getDoc<Flow>(FLOWS, id);
  if (id !== EXAMPLE_ID) return kept ?? null;
  if (!kept) return EXAMPLE;
  return kept.beat === undefined && EXAMPLE.beat !== undefined
    ? { ...kept, beat: EXAMPLE.beat }
    : kept;
}

export interface OpenFlow {
  /** Undefined while it is fetched, null where there is none. */
  flow: Flow | null | undefined;
  /** Changes it. What is typed letter by letter is not a step that is taken back by itself. */
  change: (next: Flow, isTyped?: boolean) => void;
  /** Takes the last change back. Null when there is none. */
  undo: (() => void) | null;
  drop: () => Promise<void>;
}

/** A flow that is open: every change is kept at once, and what is typed as soon as the typing rests, or before the page is left. */
export function useFlow(id: string): OpenFlow {
  const [flow, setFlow] = useState<Flow | null | undefined>(undefined);
  const [past, setPast] = useState<readonly Flow[]>([]);
  const latest = useRef<Flow | null>(null);
  const kept = useRef<Flow | null>(null);

  const keep = async () => {
    const now = latest.current;
    if (!now || now === kept.current) return;
    kept.current = now;
    await keepFlow(id, now);
  };
  useEffect(() => {
    let live = true;
    void openFlow(id).then((found) => {
      if (!live) return;
      latest.current = found;
      kept.current = found;
      setFlow(found);
    });
    const isNotLeaving = whenLeaving(() => void keep());
    return () => {
      live = false;
      isNotLeaving();
      void keep();
    };
  }, [id]);
  useEffect(() => {
    const timer = window.setTimeout(() => void keep(), KEEP_AFTER);
    return () => window.clearTimeout(timer);
  }, [flow]);

  const show = (next: Flow) => {
    latest.current = next;
    setFlow(next);
  };
  return {
    flow,
    change(next, isTyped = false) {
      const before = latest.current;
      if (!before || next === before) return;
      show(next);
      if (isTyped) return;
      setPast((all) => [...all, before].slice(-MOST_BACK));
      void keep();
    },
    undo:
      past.length === 0 || !flow
        ? null
        : () => {
            // What was typed since stays: only the syllables go back.
            const { title, artist, words } = latest.current!;
            show({ ...past.at(-1)!, title, artist, words });
            setPast(past.slice(0, -1));
            void keep();
          },
    async drop() {
      latest.current = null;
      kept.current = null;
      await dropFlow(id);
    },
  };
}
