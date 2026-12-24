// The small singing exercises as drills: each chooses its notes from the
// learner's range and from what has been learned so far. What it asks and how
// it judges is in plans.tsx.

import { useState } from 'preact/hooks';
import { catalog, learner, prefs } from '../../app/state';
import type { DrillProps } from '../../drills/types';
import { currentSong } from '../../engine/session/planner';
import {
  easyNote,
  figureFor,
  jumpFor,
  jumpsIn,
  nextBreath,
  restingNote,
  slideFor,
} from '../../engine/voice/exercise';
import { Exercise } from './Exercise';
import { breathPlan, joinPlan, jumpPlan, matchPlan, slidePlan } from './plans';

/** How many times an exercise has been tried so far. */
const triesOf = ({ def }: DrillProps) => learner().get(def.id)?.attempts ?? 0;

let lastAsked: number | null = null;

export function SingNote(props: DrillProps) {
  return (
    <Exercise
      {...props}
      make={(range) => {
        lastAsked = easyNote(range, Math.random(), lastAsked);
        return matchPlan(lastAsked, prefs.value.holdSeconds);
      }}
    />
  );
}

export function HoldNote(props: DrillProps) {
  const state = learner().get(props.def.id);
  const goal = nextBreath(state?.level ?? 0, state?.missesInARow ?? 0);
  return <Exercise {...props} make={(range) => breathPlan(restingNote(range), goal)} />;
}

export function SlideUp(props: DrillProps) {
  return <Exercise {...props} make={(range) => slidePlan(...slideFor(range, Math.random))} />;
}

export function JoinNotes(props: DrillProps) {
  return (
    <Exercise
      {...props}
      make={(range) => joinPlan(figureFor(range, triesOf(props), Math.random()))}
    />
  );
}

/** The jumps in the song that is being learned. */
function jumpsInHand(): number[] {
  const songId = currentSong(learner(), catalog.value, prefs.value.songId);
  const song = songId ? catalog.value.song(songId) : null;
  return song ? jumpsIn(song.score.melody.map((n) => n.midi)) : [];
}

export function SingJump(props: DrillProps) {
  const [isShown] = useState(props.fresh);
  return (
    <Exercise
      {...props}
      make={(range) => {
        const { from, width } = jumpFor(range, jumpsInHand(), triesOf(props), Math.random());
        return jumpPlan(from, width, isShown);
      }}
    />
  );
}
