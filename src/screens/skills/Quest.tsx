// A song as something to get to the top of: its parts as a mountain, where
// the learner is on the way up, and what waits at the top.

import type { ComponentChildren } from 'preact';
import { dayPhrase } from '../../app/format';
import { href } from '../../app/router';
import { catalog, learner } from '../../app/state';
import { chunkLabel } from '../../engine/score/chunks';
import type { SongPath, SongStep } from '../../engine/skills/catalog';
import type { Learner } from '../../engine/skills/learner';
import { IslandMap } from './IslandMap';
import { mountainNow } from './now';

/** The part of a song to go on with, and what to do with it: first every part note by note, then every part in time. */
export function goingOn(
  { steps }: SongPath,
  learner: Learner,
): { step: SongStep; skill: string; isInTime: boolean } | null {
  const byNote = steps.find((step) => !learner.known(step.notes));
  if (byNote) return { step: byNote, skill: byNote.notes, isInTime: false };
  const inTime = steps.find((step) => !learner.known(step.time));
  return inTime ? { step: inTime, skill: inTime.time, isInTime: true } : null;
}

export function Quest(props: {
  songId: string;
  /** What stands under it all. */
  foot: ComponentChildren;
  children: ComponentChildren;
}) {
  const model = learner();
  const path = catalog.value.path(props.songId)!;
  const island = mountainNow(props.songId);
  const next = goingOn(path, model);
  const wonAt = model.get(path.through)?.knownAt ?? null;
  const isBegun = path.steps.some((step) => model.introduced(step.notes));
  const label = next && chunkLabel(next.step.chunk);
  const all = 'from the first note to the last, without stopping';
  return (
    <section class="card" data-testid="song-stands">
      <h2>The way up</h2>
      <div class="quest">
        {island && <IslandMap island={island} />}
        <div>
          <p data-testid="quest-line" data-won={wonAt ? 'yes' : 'no'}>
            {!isBegun && (
              <>
                Each field is a part of the song, and the path goes through all of them. At the top
                the whole of it waits: {all}.
              </>
            )}
            {isBegun &&
              next &&
              (next.isInTime ? (
                <>
                  You can play every note of it. Now each part comes round once more, in time. You
                  are at <strong>{label}</strong>.
                </>
              ) : (
                <>
                  You are at <strong>{label}</strong>. At the top the whole of it waits: {all}.
                </>
              ))}
            {!next && !wonAt && (
              <>Every part is there. What is left is the top: all of it, {all}.</>
            )}
          </p>
          {wonAt !== null && (
            <p data-testid="quest-won">
              <strong>The flag is up.</strong> On {dayPhrase(wonAt)} you played all of it, {all}.
            </p>
          )}
          <div class="row">
            {next && (
              <a class="button" href={href(`practise/${next.skill}`)} data-testid="quest-next">
                {isBegun ? 'Go on with' : 'Begin with'} {label}
              </a>
            )}
            <a
              class={`button${next ? ' quiet' : ''}`}
              href={href(`practise/${path.through}`)}
              data-testid="quest-through"
            >
              {wonAt ? 'Play all of it again' : 'Play all of it now'}
            </a>
          </div>
          {props.children}
        </div>
      </div>
      {props.foot}
    </section>
  );
}
