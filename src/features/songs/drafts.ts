// Pages that are not finished. The editor keeps what is on it as it goes, so
// that nothing is lost when the app is closed in the middle.

import { now, putDoc, store, docsVersion } from '../../app/state';
import { readAbc, writeSheet } from '../../engine/score/abc';
import type { Place } from '../../engine/score/edit';
import { onto, penAtEnd, type Pen } from '../../engine/score/pen';
import type { Sheet } from '../../engine/score/sheet';

const KIND = 'draft';

export interface Draft {
  id: string;
  /** The song that is being changed. Absent for a new one. */
  song?: string;
  /** Where the notes of a new one come from, in words, if the learner did not write them in. */
  source?: string;
  title: string;
  bars: number;
  /** The page as the editor holds it, and as text, should a later version of the app hold it differently. */
  form: 1;
  sheet: Sheet;
  abc: string;
  at: Place;
  writes: boolean;
}

/** The name a draft of a song is kept under, and that of a new page. */
export const draftOf = (songId: string) => `of-${songId}`;
export const newDraftId = () => `new-${now().getTime().toString(36)}`;

export async function keepDraft(
  id: string,
  pen: Pen,
  { song, source }: Pick<Draft, 'song' | 'source'> = {},
): Promise<void> {
  const { sheet, at, writes } = pen;
  await putDoc<Draft>(KIND, id, {
    id,
    ...(song ? { song } : {}),
    ...(source ? { source } : {}),
    title: sheet.title,
    bars: sheet.bars.length,
    form: 1,
    sheet,
    abc: writeSheet(sheet).abc,
    at,
    writes,
  });
}

export async function dropDraft(id: string): Promise<void> {
  if ((await store.getDoc(KIND, id)) === undefined) return;
  await store.deleteDoc(KIND, id);
  docsVersion.value += 1;
}

/** The pen as it was when the draft was kept, or null when there is none. */
export async function openDraft(id: string): Promise<{ draft: Draft; pen: Pen } | null> {
  const draft = await store.getDoc<Draft>(KIND, id);
  if (!draft) return null;
  try {
    // (Writing it shows whether the page is one this version of the app can hold.)
    writeSheet(draft.sheet);
    const pen = penAtEnd(draft.sheet, draft.at.voice);
    return { draft, pen: onto({ ...pen, at: draft.at, writes: draft.writes }, draft.sheet) };
  } catch {
    return { draft, pen: penAtEnd({ ...readAbc(draft.abc), title: draft.title }) };
  }
}

/** The drafts of new songs, the latest first. */
export async function newDrafts(): Promise<Draft[]> {
  const all = await store.listDocs<Draft>(KIND);
  return all
    .filter((doc) => !doc.data.song)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((doc) => doc.data);
}
