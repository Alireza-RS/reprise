import { useEffect, useState } from 'preact/hooks';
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
