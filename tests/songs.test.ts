import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSongs,
  boot,
  bootError,
  catalog,
  changeSong,
  chooseSong,
  keepForLater,
  keepSong,
  lastRemoved,
  learner,
  prefs,
  putSongBack,
  recordAttempt,
  removeSong,
  savePrefs,
  songs,
  store,
} from '../src/app/state';
import { readAbc } from '../src/engine/score/abc';
import { blankPen, penAtEnd, pickAt, press } from '../src/engine/score/pen';
import { currentSong } from '../src/engine/session/planner';
import { READING, type SongRecord } from '../src/engine/songs/library';
import { draftOf, dropDraft, keepDraft, newDrafts, openDraft } from '../src/features/songs/drafts';

// The learner's own songs, in the running app and in its storage: what is
// added, changed, set aside, taken out and put back.

const abcOf = (body: string, title = 'Little Tune') =>
  `X:1\nT:${title}\nM:4/4\nL:1/4\nK:C\n${body}\n`;
const A = abcOf('C D E F | G4 | F E D C | C4 | E F G A | B4 | A G F E | C4 |]');
const given = (abc: string, title = 'Little Tune') => ({ title, abc, source: 'A test' });
const mine = () => songs.value.filter((song) => song.origin === 'mine');
const kept = (id: string) => store.getDoc<SongRecord>('song', id);

beforeEach(async () => {
  if (!store.deviceId) await boot();
  expect(bootError.value).toBe('');
  for (const doc of await store.listDocs('song')) await store.deleteDoc('song', doc.id);
  for (const doc of await store.listDocs('song-removed'))
    await store.deleteDoc('song-removed', doc.id);
  await savePrefs({ songId: null });
  // (The library is read anew with the next change.)
  await addSongs([]);
  for (const { id } of mine()) await removeSong(id);
});

describe('adding a song', () => {
  it('puts it into the library and the storage', async () => {
    expect(await keepSong(given(A))).toEqual({ id: 'little-tune', isNew: true });
    expect(mine().map((song) => song.title)).toEqual(['Little Tune']);
    expect(await kept('little-tune')).toMatchObject({ abc: A, source: 'A test', origin: 'mine' });
  });

  it('twice is the same as once', async () => {
    await keepSong(given(A));
    // Written in another way, the same notes are the same song.
    const again = await keepSong(given(A.replace('C D E F | G4', 'C D  E F|G4')));
    expect(again).toEqual({ id: 'little-tune', isNew: false });
    expect(mine()).toHaveLength(1);
  });

  it('of the same name but with other notes gives it a place beside the first', async () => {
    await keepSong(given(A));
    const other = await keepSong(given(abcOf('G F E D | C4 |]')));
    expect(other).toEqual({ id: 'little-tune-2', isNew: true });
    expect((await kept('little-tune'))!.abc).toBe(A);
    expect(await keepSong(given(abcOf('G F E D | C4 |]')))).toEqual({
      id: 'little-tune-2',
      isNew: false,
    });
  });

  it('is refused when it cannot be read, and leaves nothing behind', async () => {
    await expect(keepSong(given('X:1\nK:C\nz4 |]\n'))).rejects.toThrow();
    expect(mine()).toEqual([]);
    expect(await store.listDocs('song')).toEqual([]);
  });
});

describe('adding a song that the app reads better by now', () => {
  const isEarlier = () => true;
  const EARLIER = A.replace('Little Tune', 'Read Again');
  const BETTER = EARLIER.replace('C D E F | G4', 'C D E F | A4');
  const read = (abc: string) => given(abc, 'Read Again');
  const others = { abc: abcOf(`${'C4 | '.repeat(7)}C4 |]`), before: 0, after: 0 };
  /** Adds the song as it was read once, and learns its first two pieces. */
  const learnt = async () => {
    const { id } = await keepSong(read(EARLIER));
    const pieces = catalog.value.path(id)!.steps.map((step) => step.notes);
    for (const skill of pieces.slice(0, 2))
      await recordAttempt({ skill, drill: 'wait-run', correct: true, grade: 3 });
    return { id, tries: () => pieces.slice(0, 2).map((s) => learner().get(s)?.attempts ?? 0) };
  };

  it('brings it up to that, and what was learned goes with its notes', async () => {
    const { id, tries } = await learnt();
    const before = tries();
    const better = { ...read(BETTER), others };
    expect(await keepSong(better, isEarlier)).toEqual({ id, isNew: false, isRenewed: true });
    expect(mine().map((song) => song.id)).toEqual([id]);
    expect(await kept(id)).toMatchObject({ abc: BETTER, others, reading: READING });
    // It is no change of the learner's own, and the one bar that is other now starts fresh.
    expect(await kept(id)).not.toHaveProperty('original');
    expect(tries()).toEqual([0, before[1]]);
    expect(await keepSong(better, isEarlier)).toEqual({ id, isNew: false });
  });

  it('brings only what the others play where the learner has changed its page', async () => {
    const { id } = await keepSong(read(EARLIER));
    const slower = EARLIER.replace('L:1/4', 'L:1/4\nQ:1/4=66');
    await changeSong(id, { abc: slower });
    const again = await keepSong({ ...read(EARLIER), others }, isEarlier);
    expect(again).toEqual({ id, isNew: false, isRenewed: true });
    expect(await kept(id)).toMatchObject({ abc: slower, original: EARLIER, others });
    // With other notes than theirs it goes beside it.
    expect(await keepSong(read(BETTER), isEarlier)).toEqual({ id: `${id}-2`, isNew: true });
    expect((await kept(id))!.abc).toBe(slower);
  });

  it('also brings back one that was taken out', async () => {
    const { id, tries } = await learnt();
    const before = tries();
    await removeSong(id);
    expect(await keepSong(read(BETTER), isEarlier)).toEqual({ id, isNew: true });
    expect(tries()).toEqual([0, before[1]]);
    expect(await store.listDocs('song-removed')).toEqual([]);
  });
});

describe('changing a song', () => {
  it('keeps the page as it first arrived, until the change is taken back', async () => {
    const { id } = await keepSong(given(A));
    const changed = A.replace('G4', 'A4');
    await changeSong(id, { abc: changed });
    expect(await kept(id)).toMatchObject({ abc: changed, original: A });
    await changeSong(id, { abc: A.replace('G4', 'B4') });
    expect((await kept(id))!.original).toBe(A);
    await changeSong(id, { abc: A });
    expect(await kept(id)).not.toHaveProperty('original');
    expect(await kept(id)).not.toHaveProperty('editedAt');
  });

  it('keeps what was learned of the bars that stayed, and says so in the log', async () => {
    const { id } = await keepSong(given(A));
    const [first, second] = catalog.value.path(id)!.steps.map((step) => step.notes);
    for (const skill of [first!, second!])
      await recordAttempt({ skill, drill: 'wait-run', correct: true, grade: 3 });
    const learned = learner().get(first!)!.attempts;
    const changes = async () =>
      (await store.events()).filter((event) => event.type === 'song-changed').length;
    const told = await changes();
    // The change is in the first piece: it starts fresh, and the second is known as before.
    await changeSong(id, { abc: A.replace('C D E F | G4', 'C D E F | A4') });
    expect(learner().get(first!)?.attempts ?? 0).toBe(0);
    expect(learner().get(second!)!.attempts).toBe(1);
    expect(await changes()).toBe(told + 1);
    // Another name is no change of the notes.
    await changeSong(id, { title: 'Renamed' });
    expect(await changes()).toBe(told + 1);
    await changeSong(id, { abc: A });
    expect(learner().get(first!)!.attempts).toBe(learned);
  });

  it('of the app itself gives the learner a copy of it', async () => {
    const own = songs.value.find((song) => song.origin === 'built-in')!;
    await changeSong(own.id, { title: 'My way' });
    expect(mine().map((song) => [song.id, song.title])).toEqual([[own.id, 'My way']]);
    // Taken out again, the tune that came with the app is there as it was.
    await removeSong(own.id);
    expect(songs.value.find((song) => song.id === own.id)).toMatchObject({
      origin: 'built-in',
      title: own.title,
    });
  });
});

describe('taking a song out', () => {
  it('is no loss: it can be put back as it was', async () => {
    const { id } = await keepSong(given(A));
    await chooseSong(id);
    await removeSong(id);
    expect(mine()).toEqual([]);
    expect(prefs.value.songId).toBeNull();
    expect(lastRemoved.value).toEqual({ id, title: 'Little Tune' });
    await putSongBack(id);
    expect(mine().map((song) => song.id)).toEqual([id]);
    expect(await kept(id)).toMatchObject({ abc: A });
    expect(lastRemoved.value).toBeNull();
    expect(await store.listDocs('song-removed')).toEqual([]);
  });

  it('leaves its place to the same song, and not to another of that name', async () => {
    const { id } = await keepSong(given(A));
    await removeSong(id);
    // Its history is still in the log under this id, so other notes get another one.
    expect((await keepSong(given(abcOf('G F E D | C4 |]')))).id).toBe('little-tune-2');
    expect(await keepSong(given(A))).toEqual({ id, isNew: true });
    expect(await store.listDocs('song-removed')).toEqual([]);
  });
});

describe('a goal for later', () => {
  const next = () => currentSong(learner(), catalog.value, prefs.value.songId);

  it('is left alone by the sessions until it is chosen', async () => {
    const { id } = await keepSong({ ...given(A), waits: true });
    expect(mine()[0]!.waits).toBe(true);
    expect(next()).not.toBe(id);
    expect(songs.value.find((song) => song.id === next())!.origin).toBe('built-in');
    await chooseSong(id);
    expect(next()).toBe(id);
    expect(await kept(id)).not.toHaveProperty('waits');
  });

  it('can become one again', async () => {
    const { id } = await keepSong(given(A));
    // A song that was added to be practised is taken up without being asked for.
    expect(next()).toBe(id);
    await chooseSong(id);
    await keepForLater(id);
    expect(prefs.value.songId).toBeNull();
    expect(next()).not.toBe(id);
    expect((await kept(id))!.waits).toBe(true);
  });

  it('stays one when its notes are changed', async () => {
    const { id } = await keepSong({ ...given(A), waits: true });
    await changeSong(id, { abc: A.replace('G4', 'A4') });
    expect((await kept(id))!.waits).toBe(true);
  });
});

describe('a page that is not finished', () => {
  it('comes back as it was, with the pen where it stood', async () => {
    const pen = [60, 62, 64].reduce(press, blankPen('Half of it'));
    await keepDraft('new-1', pen);
    const { draft, pen: back } = (await openDraft('new-1'))!;
    expect(draft).toMatchObject({ title: 'Half of it', bars: 1 });
    expect(back).toMatchObject({ sheet: pen.sheet, at: pen.at, writes: true });
    const picked = pickAt(pen, { voice: 0, bar: 0, event: 1 });
    await keepDraft('new-1', picked);
    expect((await openDraft('new-1'))!.pen).toMatchObject({ at: picked.at, writes: false });
  });

  it('remembers where its notes come from, if nobody wrote them in', async () => {
    const pen = press(blankPen('One'), 60);
    await keepDraft('new-1', pen, { source: 'From a recording' });
    expect((await openDraft('new-1'))!.draft.source).toBe('From a recording');
    await keepDraft('new-1', pen);
    expect((await openDraft('new-1'))!.draft).not.toHaveProperty('source');
    await dropDraft('new-1');
  });

  it('is listed until it is finished or thrown away, but not when it is a change of a song', async () => {
    const pen = press(blankPen('One'), 60);
    await keepDraft('new-1', pen);
    await new Promise((done) => setTimeout(done, 5));
    await keepDraft('new-2', { ...pen, sheet: { ...pen.sheet, title: 'Two' } });
    await keepDraft(draftOf('little-tune'), pen, { song: 'little-tune' });
    expect((await newDrafts()).map((draft) => draft.title)).toEqual(['Two', 'One']);
    for (const id of ['new-1', 'new-2', draftOf('little-tune')]) await dropDraft(id);
    expect(await newDrafts()).toEqual([]);
    expect(await openDraft('new-1')).toBeNull();
    // To drop what is not there is no trouble.
    await dropDraft('new-1');
  });

  it('is read from its text when it was kept by a version that held pages in another way', async () => {
    const pen = penAtEnd(readAbc(abcOf('C D E F | G4 |]', 'Old')));
    await keepDraft('new-3', pen);
    const doc = (await store.getDoc<object>('draft', 'new-3'))!;
    await store.putDoc('draft', 'new-3', { ...doc, sheet: { pages: 'of another kind' } });
    const { pen: back } = (await openDraft('new-3'))!;
    expect(back.sheet.title).toBe('Old');
    expect(back.sheet.bars).toHaveLength(2);
    await dropDraft('new-3');
  });
});
