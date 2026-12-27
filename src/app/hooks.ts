import { effect } from '@preact/signals';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { docsVersion, store } from './state';

export interface StoredDoc<T> {
  id: string;
  data: T;
  updatedAt: number;
}

/** Every stored document of one kind, reloaded whenever any document changes. Null while loading. */
export function useDocs<T>(kind: string): StoredDoc<T>[] | null {
  const [list, setList] = useState<StoredDoc<T>[] | null>(null);
  const version = docsVersion.value;
  useEffect(() => {
    let live = true;
    void store.listDocs<T>(kind).then((docs) => {
      if (live) setList(docs);
    });
    return () => {
      live = false;
    };
  }, [kind, version]);
  return list;
}

/**
 * Does something at every change of a signal that it reads, and in the same frame. What
 * `useSignalEffect` does comes a frame later: a line that it moves runs behind whatever lights up.
 */
export function useInStep(run: () => void, deps: readonly unknown[]): void {
  useLayoutEffect(() => effect(run), deps);
}

/** A value that follows another one once that has stood still for a while. */
export function useSettled<T>(value: T, after: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), after);
    return () => clearTimeout(timer);
  }, [value, after]);
  return settled;
}

/** A clock that redraws the component a few times a second while `running`. Returns seconds since `startMs` on the page's clock. */
export function useElapsed(startMs: number | null, running: boolean, everyMs = 200): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running || startMs === null) return;
    const id = window.setInterval(() => tick((n) => n + 1), everyMs);
    return () => window.clearInterval(id);
  }, [running, startMs, everyMs]);
  return startMs === null ? 0 : Math.max(0, (performance.now() - startMs) / 1000);
}

/** Keeps the screen from going dark while something runs that nobody touches. Where a device cannot, nothing happens. */
export function useAwake(isRunning: boolean): void {
  useEffect(() => {
    if (!isRunning || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    // The device takes the lock back whenever the page is out of sight.
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((given) => {
          if (live) lock = given;
          else void given.release();
        })
        .catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [isRunning]);
}

/** How wide a box is and how large its letters are, in pixels, so that a drawing in it can keep its text readable at every width. */
export function useBoxSize(box: RefObject<HTMLElement | null>): { width: number; unit: number } {
  const [size, setSize] = useState({ width: 0, unit: 17 });
  useLayoutEffect(() => {
    const host = box.current!;
    const measure = () => {
      const now = {
        width: host.clientWidth,
        unit: parseFloat(getComputedStyle(host).fontSize) || 17,
      };
      setSize((old) => (old.width === now.width && old.unit === now.unit ? old : now));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, []);
  return size;
}
