// A beat is made ready when it is first wanted: the drums of a pattern are
// fetched and laid out, a recorded beat is fetched and unpacked. On a web page
// that can fail, and then the page says so.

import { signal } from '@preact/signals';
import { instrumentFile } from '../../app/host';
import { store } from '../../app/state';
import { readyBeat, type BeatSaid, type ReadyBeat } from '../../audio/beats';
import { readyLoop, type LoopSource } from '../../audio/loops';
import { isGroove } from '../../engine/flow/grooves';
import {
  fileOfLoop,
  isOwn,
  keptAs,
  loopOfOwn,
  LOOPS,
  turned,
  type Loop,
  type OwnBeat,
} from '../../engine/flow/loops';

/** What the learner's own beats are kept as in the record: the sound among its files, and what is known about it among its documents. */
export const BEAT = 'beat';

/** A beat that is asked for: a drum pattern, one of the app's recorded beats or one of the learner's own, at a speed. */
export type AskedBeat = Omit<BeatSaid, 'id'> & { id: string };

/** What could not be had: the sounds that are fetched, or a sound file of the learner's own. */
const missing = signal<'fetched' | 'own' | null>(null);

/** One of the learner's own as the record has it now. */
export const ownBeat = async (id: string): Promise<OwnBeat | undefined> =>
  (await store.getDoc<OwnBeat>(BEAT, keptAs(id))) ?? undefined;

/** A recorded beat by its id, and where its sound comes from. Nothing where there is none of that name. */
export async function recorded(id: string): Promise<{ loop: Loop; source: LoopSource } | null> {
  const own = isOwn(id) ? await ownBeat(id) : undefined;
  const loop = own ? loopOfOwn(keptAs(id), own) : LOOPS.find((one) => one.id === id);
  if (!loop) return null;
  const file = own
    ? async () => {
        const kept = await store.getBlob(own.file);
        if (!kept) throw new Error('The sound of this beat is not on this device');
        return kept.blob.arrayBuffer();
      }
    : () => instrumentFile(fileOfLoop(id), true);
  const { from, long, bars } = loop;
  return { loop, source: { key: id, file, marked: !own, from, long, bars } };
}

async function made(said: AskedBeat): Promise<ReadyBeat> {
  if (isGroove(said.id)) return readyBeat({ ...said, id: said.id });
  const found = await recorded(said.id);
  if (!found) throw new Error(`There is no beat called ${said.id}`);
  return readyLoop(found.source, turned(found.loop, said.bpm));
}

/** The beat, ready to be played, or nothing where its sound could not be had. */
export async function fetchBeat(said: AskedBeat): Promise<ReadyBeat | null> {
  const beat = await made(said).catch(() => null);
  missing.value = beat ? null : isOwn(said.id) ? 'own' : 'fetched';
  return beat;
}

/** Says that a beat's sound is missing, for as long as it is. */
export const NoBeat = () =>
  missing.value === 'fetched' ? (
    <p class="note-box small" role="alert" data-testid="no-beat">
      The sounds of the beats could not be fetched. Is this device connected? Press the button once
      more, and the app tries again. They are needed only once: from then on the beats play without
      a connection too.
    </p>
  ) : missing.value === 'own' ? (
    <p class="note-box small" role="alert" data-testid="no-beat">
      The sound file of this beat could not be played. It may not be on this device: a record that
      travels between devices can leave large files behind. Or this device cannot read that kind of
      file.
    </p>
  ) : null;
