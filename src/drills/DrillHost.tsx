import { useLayoutEffect, useState } from 'preact/hooks';
import { scrollToTop } from '../app/scroll';
import { catalog } from '../app/state';
import { lessonById } from '../content/lessons';
import type { SkillDef } from '../engine/skills/types';
import { ResultShown } from './common';
import { DRILLS } from './registry';
import type { DrillResult } from './types';
import { InShort } from '../ui/lesson/Text';

/** Runs one drill for one skill, with its "why" a tap away. */
export function DrillHost(props: {
  def: SkillDef;
  fresh: boolean;
  /** See DrillProps. */
  inShort?: boolean;
  inParts?: boolean;
  /** Called once, when the result is on the screen. */
  onShown: (result: DrillResult) => void;
  /** Called when the learner goes on from there. */
  onDone: (result: DrillResult) => void;
  label?: string;
}) {
  const { def } = props;
  const Component = DRILLS[def.drill];
  const [showWhy, setShowWhy] = useState(false);
  /** The title of a question about a note names the note. It is not shown before the answer is in. */
  const [isAnswered, setIsAnswered] = useState(false);
  const title = isAnswered ? def.title : (def.asks ?? def.title);
  const lesson = lessonById(def.why);
  // A lesson that is about to be read opens with its own title.
  const titled = def.drill !== 'why' || (!props.fresh && !props.inShort);
  // Whatever the one before it was scrolled to, a drill is met from its beginning.
  useLayoutEffect(scrollToTop, []);
  void catalog.value;
  return (
    <section
      data-testid="drill"
      data-skill={def.id}
      data-drill={def.drill}
      {...(def.params.fromBar !== undefined
        ? { 'data-bars': `${String(def.params.fromBar)}-${String(def.params.toBar)}` }
        : {})}
    >
      <div class="drill-top">
        <span class="small muted">
          {[props.label, titled ? title : undefined].filter(Boolean).join(': ')}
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
          <InShort lesson={lesson} />
        </div>
      )}
      {Component ? (
        <ResultShown.Provider
          value={(result) => {
            setIsAnswered(true);
            props.onShown(result);
          }}
        >
          <Component
            def={def}
            fresh={props.fresh}
            inShort={props.inShort ?? false}
            inParts={props.inParts ?? false}
            onDone={props.onDone}
          />
        </ResultShown.Provider>
      ) : (
        <p>This kind of practice is not part of this build of the app.</p>
      )}
    </section>
  );
}
