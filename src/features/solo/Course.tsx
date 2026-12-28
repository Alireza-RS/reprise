// The lessons on avaz as a way that one walks, from one breath to a whole avaz.
// The first page shows how far the learner has come on it. Whatever else on
// these pages belongs to a lesson leads there, and calls it by its number.

import { digits, type Both } from '../../app/farsi';
import { href } from '../../app/router';
import { learner } from '../../app/state';
import { CHAPTERS, type Lesson } from '../../content/lessons';
import { lessonMinutes } from '../../content/lessons/parts';
import { Lines, Named } from '../../ui/farsi';
import { minutesLong } from '../../ui/lesson/words';

const LESSONS: readonly Lesson[] = CHAPTERS.find(({ id }) => id === 'avaz')!.lessons;
const titleOf = ({ farsi }: Lesson): Both => farsi!.title;

/** The way to a lesson, on whatever page there is something that belongs to it. */
export function ToLesson({ id }: { id: string }) {
  const at = LESSONS.findIndex((one) => one.id === id);
  const [fa, en] = titleOf(LESSONS[at]!);
  return (
    <a class="to-lesson" href={href(`why/${id}`)}>
      <Named of={[`درس ${digits(at + 1)}: ${fa}`, `Lesson ${at + 1}: ${en}`]} />
    </a>
  );
}

const readOf = ({ id, steps }: Lesson): number => Math.min(learner().stepsRead(id), steps.length);
const isRead = (lesson: Lesson): boolean => readOf(lesson) === lesson.steps.length;
/** The one to go on with, counted from 0. -1 once all of them have been read. */
const next = (): number => LESSONS.findIndex((one) => !isRead(one));

/** Whether there is still a lesson to be read. */
export const isUnderWay = (): boolean => next() >= 0;

const ABOUT: Both = [
  `${digits(LESSONS.length)} تا درس، از یه نفس تا یه آواز کامل. هر کدوم روی آواز واقعی ساخته شده: گوش می‌کنی، می‌بینی توی صدا چی شد، و خودت می‌خونیش. لازم نیست هیچی از قبل بلد باشی.`,
  `${LESSONS.length} lessons, from one breath to a whole avaz. Each is built on real singing: you listen, you see what happened in the voice, and you sing it yourself. You need not know anything beforehand.`,
];
const ALL_READ: Both = [
  `هر ${digits(LESSONS.length)} تا درس رو خوندی. حالا برگرد به لحظه‌های ماندگار، و ببین چی می‌شنوی که قبلا نمی‌شنیدی.`,
  `You have read all ${LESSONS.length} lessons. Now go back to the unforgettable moments, and see what you hear in them that you did not hear before.`,
];

/** All of them, and one large button that goes on from where the learner is. */
export function Course() {
  const at = next();
  const lesson = LESSONS[at];
  const says = (): Both => {
    if (lesson && readOf(lesson) > 0)
      return [`ادامه درس ${digits(at + 1)}`, `Go on with lesson ${at + 1}`];
    return at === 0
      ? ['درس اول رو شروع کن', 'Begin the first lesson']
      : [`برو سراغ درس ${digits(at + 1)}`, `On to lesson ${at + 1}`];
  };
  return (
    <section class="card" data-testid="course">
      <h2>
        <Named of={['درس‌های آواز', 'The lessons of avaz']} />
      </h2>
      <Lines of={lesson ? ABOUT : ALL_READ} />
      {lesson && (
        <div class="row">
          <a class="button primary big" href={href(`why/${lesson.id}`)} data-testid="to-lesson">
            <Named of={says()} />
          </a>
        </div>
      )}
      <ol class="way">
        {LESSONS.map((one, k) => (
          <li key={one.id} class={isRead(one) ? 'read' : k === at ? 'here' : ''}>
            <a
              href={href(`why/${one.id}`)}
              aria-current={k === at ? 'step' : undefined}
              data-testid={`way-${k + 1}`}
            >
              <span class="stop">{digits(k + 1)}</span>
              <Named of={titleOf(one)} />
              <span class="long">
                <Named of={isRead(one) ? ['خوندی ✓', 'read'] : minutesLong(lessonMinutes(one))} />
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
