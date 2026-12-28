// The four words that somebody needs who begins with this music, and what they
// sound like in the voice of a singer. Each needs only the ones before it.
// What sounds is drawn as well, the way a phrase is drawn later.

import type { Both } from '../../app/farsi';
import { Lines } from '../../ui/farsi';
import { Nastaliq } from '../../ui/Nastaliq';
import { ToLesson } from './Course';
import { MAHUR, SHUR } from './daramad';
import { Beside, Fetched, type Part } from './Passage';
import { BOTH_WAYS, DASHTI, FIRST, HALFWAY, WITH_LEAPS } from './passages';

const WORDS: readonly {
  name: Both;
  says: Both;
  parts: readonly Part[];
  /** The lesson in which there is more of it. */
  lesson: string;
}[] = [
  {
    name: ['نت اصلی', 'The home note'],
    says: [
      'همون نتی که خواننده آخرش بهش برمی‌گرده. توی نمودار با خط‌چین کشیده شده. تا بهش نرسیده، انگار جمله نصفه مونده.',
      'The note to which the singer comes back in the end. In the graph it is the dashed line. Until then it sounds as if the phrase had stopped halfway.',
    ],
    parts: HALFWAY,
    lesson: 'avaz-home',
  },
  {
    name: ['دستگاه', 'Dastgah'],
    says: [
      'یه خانواده از آهنگ‌ها، با نت‌ها و حال‌وهوای خودش. ۷ تا دستگاه داریم. اینجا یه خواننده از یه نت اصلی دو تا نت بالا می‌ره و برمی‌گرده: یه بار توی ماهور، یه بار توی شور. نت‌های ماهور تقریبا همون نت‌های پیانوئه، برای همین با ماهور شروع می‌کنی.',
      'A family of tunes, with its own notes and its own mood. There are 7. Here one singer goes up by two notes from the same home note and comes back: once in Mahur, and once in Shur. The notes of Mahur are nearly those of a piano, and that is why you begin with Mahur.',
    ],
    parts: BOTH_WAYS,
    lesson: 'avaz-dastgah',
  },
  {
    name: ['درآمد', 'Daramad'],
    says: [
      'شروع آواز: چند تا جمله آروم که گوش رو با اون دستگاه آشنا می‌کنه. «درآمد ماهور» یعنی شروع یه آواز با نت‌های ماهور.',
      'The beginning of an avaz: a few calm phrases that let the ear get to know the dastgah. The daramad of Mahur is the beginning of an avaz with the notes of Mahur.',
    ],
    parts: [{ name: ['اولین جمله ماهور', 'The first phrase of Mahur'], of: MAHUR, span: FIRST }],
    lesson: 'avaz-daramad',
  },
  {
    name: ['تحریر', 'Tahrir'],
    says: [
      'صدا روی یه نت چند بار تند بالا می‌پره و برمی‌گرده، مثل صدای بلبل.',
      'On one note the voice leaps up and back several times, quickly, like the song of a nightingale.',
    ],
    parts: WITH_LEAPS,
    lesson: 'tahrir',
  },
];

export function ByEar() {
  return (
    <>
      <Lines of={['روی هر کدوم بزن تا بشنویش.', 'Press any of them to hear it.']} />
      <dl class="by-ear" data-testid="by-ear">
        {WORDS.map(({ name, says, parts, lesson }) => (
          <div key={name[1]}>
            <dt>
              <span class="nastaliq">
                <Nastaliq text={name[0]} />
              </span>
              <span class="cap" lang="en" dir="ltr">
                {name[1]}
              </span>
            </dt>
            <dd>
              <Lines of={says} />
              <Beside parts={parts} isSaid />
              <ToLesson id={lesson} />
            </dd>
          </div>
        ))}
      </dl>
      <Fetched all={[MAHUR, SHUR, DASHTI]} />
    </>
  );
}
