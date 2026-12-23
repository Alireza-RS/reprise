import { useState } from 'preact/hooks';
import { catalog } from '../app/state';
import { lessonById } from '../content/lessons';
import type { SkillDef } from '../engine/skills/types';
import { ResultShown } from './common';
import { DRILLS } from './registry';
import type { DrillResult } from './types';
import { LessonBody } from './Why';
import { rem } from '../ui/rem';

/** Runs one drill for one skill, with its "why" a tap away. */
export function DrillHost(props: {
  def: SkillDef;
  fresh: boolean;
  /** Called once, when the result is on the screen. */
  onShown: (result: DrillResult) => void;
  /** Called when the learner goes on from there. */
  onDone: (result: DrillResult) => void;
  label?: string;
}) {
  const { def } = props;
  const Component = DRILLS[def.drill];
  const [showWhy, setShowWhy] = useState(false);
  const lesson = lessonById(def.why);
  void catalog.value;
  return (
    <section data-testid="drill" data-skill={def.id} data-drill={def.drill}>
      <div class="row spread" style={{ marginBottom: rem(0.6) }}>
        <span class="small muted">
          {props.label ? `${props.label}: ` : ''}
          {def.title}
        </span>
        {lesson && def.drill !== 'why' && (
          <button
            type="button"
            class="quiet small"
            onClick={() => setShowWhy(!showWhy)}
            data-testid="why-toggle"
          >
            {showWhy ? 'Hide the why' : 'Why?'}
          </button>
        )}
      </div>
      {showWhy && lesson && (
        <div class="card">
          <LessonBody lessonId={lesson.id} />
        </div>
      )}
      {Component ? (
        <ResultShown.Provider value={props.onShown}>
          <Component def={def} fresh={props.fresh} onDone={props.onDone} />
        </ResultShown.Provider>
      ) : (
        <p>This kind of practice is not part of this build of the app.</p>
      )}
    </section>
  );
}
