// How a piece works: the page of this part of the app. It lists what a
// listener learns to hear in a piece, beyond what its notes are made of, and
// says of each subject whether there is something to hear and do yet.

import { href } from '../../app/router';
import { lessonById } from '../../content/lessons';
import { SUBJECTS, type Subject } from '../../content/works';
import { PageTop } from '../../ui/PageTop';
import { Reached } from '../ear/parts';
import { LINES_LEVELS, LINES_SKILL } from '../../engine/works/which';
import { WHICH } from './words';

/** The lessons that go with the first subject. */
const LESSONS = ['streams', 'following', 'counterpoint'] as const;

function Lines({ subject }: { subject: Subject }) {
  return (
    <section class="card works-first" data-testid={`subject-${subject.id}`} data-built="yes">
      <p class="label">Begin here</p>
      <h2>{subject.title}</h2>
      <p>{subject.text}</p>
      <div class="tiles">
        <a class="tile" href={href('works/birds')} data-testid="to-birds">
          <strong>The three birds</strong>
          <span class="small muted">
            A good half minute of “Spring” by Vivaldi, in five steps: one violin alone, add the
            second, move your attention, add the third, and then the same three as one.
          </span>
        </a>
        <a class="tile" href={href(`practise/${LINES_SKILL}`)} data-testid="to-lines-game">
          <strong>{WHICH.name}</strong>
          <span class="small muted">{WHICH.good}</span>
          <Reached skill={LINES_SKILL} levels={LINES_LEVELS} />
        </a>
      </div>
      <p class="small muted works-term">In the words of musicians: {subject.term}</p>
      <div class="row left">
        {LESSONS.flatMap((id) => {
          const lesson = lessonById(id);
          return lesson ? (
            <a class="button" href={href(`why/${id}`)} data-testid={`lesson-${id}`}>
              {lesson.title}
            </a>
          ) : (
            []
          );
        })}
      </div>
    </section>
  );
}

/** What leads to a subject that is there after the first: its page, and the lesson that goes with it. */
const LATER: Record<string, { page: string; name: string; says: string; lesson: string }> = {
  sentences: {
    page: 'works/sentences',
    name: 'The sentences of the “Ode to Joy”',
    says: 'Sixteen bars in five steps: press where a sentence ends, its four sentences one by one, two endings side by side, the question and its answer, and then all four voices.',
    lesson: 'sentences',
  },
  shape: {
    page: 'works/returns',
    name: 'The plan of “Spring”',
    says: 'The whole first movement in five steps: its tune in two halves, the first time it comes back, the movement on one line, the same with the line put away and a button to press, and the tune beside itself moved and changed.',
    lesson: 'returns',
  },
};

/** A subject that is there, after the first. */
function Later({ subject }: { subject: Subject }) {
  const its = LATER[subject.id];
  if (!its) return null;
  const lesson = lessonById(its.lesson);
  return (
    <section class="card works-first" data-testid={`subject-${subject.id}`} data-built="yes">
      <p class="label">Then</p>
      <h2>{subject.title}</h2>
      <p>{subject.text}</p>
      <div class="tiles">
        <a class="tile" href={href(its.page)} data-testid={`to-${its.page.split('/')[1]}`}>
          <strong>{its.name}</strong>
          <span class="small muted">{its.says}</span>
        </a>
      </div>
      <p class="small muted works-term">In the words of musicians: {subject.term}</p>
      {lesson && (
        <div class="row left">
          <a class="button" href={href(`why/${its.lesson}`)} data-testid={`lesson-${its.lesson}`}>
            {lesson.title}
          </a>
        </div>
      )}
    </section>
  );
}

export function WorksScreen() {
  const [first, ...rest] = SUBJECTS;
  const later = rest.filter(({ isBuilt }) => isBuilt);
  const waiting = rest.filter(({ isBuilt }) => !isBuilt);
  return (
    <main class="page works" data-testid="works">
      <PageTop title="How a piece works" label="Listen" tone="slate" />
      <p>
        The lessons say what music is made of: notes, scales, chords, the beat. This part is about
        what a piece does with them, and each subject is heard on a real piece that comes with the
        app.
      </p>
      {first && <Lines subject={first} />}
      {later.map((subject) => (
        <Later subject={subject} key={subject.id} />
      ))}
      {waiting.length > 0 && (
        <section data-testid="works-waiting" data-count={waiting.length}>
          <h2>What comes after them</h2>
          <p class="muted">
            These belong to hearing how a piece works as well. None of them is built yet, and each
            will be heard on a real piece like those above.
          </p>
          <div class="tiles">
            {waiting.map((subject) => (
              <div
                class="tile unbuilt"
                data-testid={`subject-${subject.id}`}
                data-built="no"
                key={subject.id}
              >
                <strong>{subject.title}</strong>
                <span class="small muted">{subject.text}</span>
                <span class="small muted works-term">Musicians say: {subject.term}</span>
                <span class="pill">Not built yet</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
