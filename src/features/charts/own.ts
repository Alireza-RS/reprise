// The learner's own chord sheets, kept in the record like their songs.

import { useMemo } from 'preact/hooks';
import { useDocs } from '../../app/hooks';
import { docsVersion, now, putDoc, store } from '../../app/state';
import { asOwnSheet, openSheet, type Opened, type OwnSheet } from '../../engine/charts/own';

const KIND = 'chart';

const BEGINS = 'own-';
/** Whether a chart is one of the learner's own, by its name. */
export const isOwn = (id: string): boolean => id.startsWith(BEGINS);
export const newSheetId = (): string => `${BEGINS}${now().getTime().toString(36)}`;
/** When one of them was pasted: its name says so. */
export const pastedAt = (id: string): number => parseInt(id.slice(BEGINS.length), 36) || 0;

export const keepSheet = (id: string, own: OwnSheet): Promise<void> =>
  putDoc<OwnSheet>(KIND, id, own);

let before: Promise<unknown> = Promise.resolve();
/**
 * Changes something about one that is kept. Each change begins with what the one before it has written, so
 * that none is lost when two of them follow each other quickly.
 */
export function changeSheet(id: string, change: (kept: Kept) => OwnSheet): Promise<void> {
  const done = before.then(async () => {
    const own = asOwnSheet(await store.getDoc<OwnSheet>(KIND, id));
    if (own) await keepSheet(id, change({ id, own, opened: openSheet(id, own) }));
  });
  before = done.catch(() => undefined);
  return done;
}

export async function dropSheet(id: string): Promise<void> {
  await store.deleteDoc(KIND, id);
  docsVersion.value += 1;
}

export interface Kept {
  id: string;
  own: OwnSheet;
  opened: Opened;
}

/** One of them, and what comes of it. Undefined while it is fetched, null where there is none. */
export function useSheet(id: string): Kept | null | undefined {
  const all = useDocs<OwnSheet>(KIND);
  const own = asOwnSheet(all?.find((doc) => doc.id === id)?.data);
  // (With every change of any document all of them are read anew. Only another content counts.)
  const text = own && JSON.stringify(own);
  return useMemo(() => {
    if (!all) return undefined;
    if (!text) return null;
    const its = JSON.parse(text) as OwnSheet;
    return { id, own: its, opened: openSheet(id, its) };
  }, [id, text, !all]);
}

/** All of them by their names. Null while they are fetched. */
export function useSheets(): { id: string; own: OwnSheet }[] | null {
  const all = useDocs<OwnSheet>(KIND);
  return useMemo(
    () =>
      all &&
      all
        .flatMap(({ id, data }) => {
          const own = asOwnSheet(data);
          return own ? [{ id, own }] : [];
        })
        .sort((a, b) => a.own.title.localeCompare(b.own.title)),
    [all],
  );
}
