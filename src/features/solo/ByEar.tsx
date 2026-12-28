// The four words that somebody needs who begins with this music, and what they
// sound like. Each needs only the ones before it. The heights are those of the
// openings that the app fetches, and a plain tone stands in for the voice. What
// sounds is drawn as well, the way a phrase is drawn later.

import { useMemo } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { href } from '../../app/router';
import { audio, playSamples } from '../../audio/engine';
import { toneOf } from '../../engine/solo/tone';
import type { VoicePoint } from '../../engine/voice/line';
import { useStage } from '../../ui/demos/kit';
import { heldWith, HOME, sungAs } from '../../ui/demos/solo';
import { Lines, Named } from '../../ui/farsi';
import { Nastaliq } from '../../ui/Nastaliq';
import { SmallLine } from './Picture';

/** All of it sounds so many half steps higher than in the lessons: there the home note is that of the first opening. */
const UP = 9;

/** The same few steps with the notes of a dastgah: the two above the home note, and the one below it, in cents. */
const steps = (next: number, after: number, below: number) =>
  sungAs([
    [0, 0.5],
    [next, 0.4],
    [after, 0.7],
    [next, 0.4],
    [0, 0.5],
    [below, 0.5],
    [0, 1.4],
  ]);
/** On the way home, and home. */
const halfway = [
  [0, 0.4],
  [222, 0.4],
  [403, 0.8],
  [222, 0.4],
] as const;

interface Sound {
  says: Both;
  line: () => VoicePoint[];
}
const WORDS: readonly {
  name: Both;
  says: Both;
  sounds: readonly Sound[];
  /** The lesson in which there is more of it. */
  more?: { lesson: string; says: Both };
}[] = [
  {
    name: ['نت اصلی', 'The home note'],
    says: [
      'همون نتی که خواننده آخرش بهش برمی‌گرده. توی شکل با خط‌چین کشیده شده. تا بهش نرسیده، انگار جمله نصفه مونده.',
      'The note to which the singer comes back in the end. In the drawing it is the dashed line. Until then it sounds as if the phrase had stopped halfway.',
    ],
    sounds: [
      { says: ['نصفه', 'Halfway'], line: () => sungAs([...halfway, [-94, 1.5]]) },
      { says: ['تا آخر', 'To the end'], line: () => sungAs([...halfway, [-94, 0.5], [0, 1.6]]) },
    ],
  },
  {
    name: ['دستگاه', 'Dastgah'],
    says: [
      'یه خانواده از آهنگ‌ها، با نت‌ها و حال‌وهوای خودش. ۷ تا دستگاه داریم. اینجا یه آهنگ کوتاه رو اول با نت‌های ماهور می‌شنوی، بعد با نت‌های شور. با ماهور شروع می‌کنی، چون نت‌هاش با نت‌های پیانو تقریباً یکیه.',
      'A family of tunes, with its own notes and its own mood. There are 7. Here you hear one short tune, first with the notes of Mahur, and then with those of Shur. You begin with Mahur, because its notes are nearly those of a piano.',
    ],
    sounds: [
      { says: ['ماهور', 'Mahur'], line: () => steps(222, 403, -94) },
      { says: ['شور', 'Shur'], line: () => steps(119, 288, -211) },
    ],
    more: {
      lesson: 'between-keys',
      says: ['شور یه نت داره که پیانو نداره', 'Shur has a note that no piano has'],
    },
  },
  {
    name: ['درآمد', 'Daramad'],
    says: [
      'شروع آواز: چند تا جمله آروم که گوش رو با اون دستگاه آشنا می‌کنه. «درآمد ماهور» یعنی شروع یه آواز با نت‌های ماهور.',
      'The beginning of an avaz: a few calm phrases that let the ear get to know the dastgah. The daramad of Mahur is the beginning of an avaz with the notes of Mahur.',
    ],
    sounds: [],
  },
  {
    name: ['تحریر', 'Tahrir'],
    says: [
      'صدا روی یه نت چند بار تند بالا می‌پره و برمی‌گرده، مثل صدای بلبل.',
      'On one note the voice leaps up and back several times, quickly, like the song of a nightingale.',
    ],
    sounds: [
      { says: ['بدون تحریر', 'Without tahrir'], line: () => sungAs([[0, 1.5]]) },
      { says: ['با تحریر', 'With tahrir'], line: () => heldWith('flips') },
    ],
    more: { lesson: 'tahrir', says: ['بیشتر درباره تحریر', 'More about tahrir'] },
  },
];

const lengthOf = (line: readonly VoicePoint[]): number => line.at(-1)!.ms / 1000;

/** What is heard of one word, side by side and drawn on the same scale. */
function Sounds({ of }: { of: readonly Sound[] }) {
  const { lines, scale } = useMemo(() => {
    const lines = of.map(({ line }) => line());
    const heights = lines.flat().map(({ midi }) => midi);
    return {
      lines,
      scale: {
        longest: Math.max(...lines.map(lengthOf)),
        low: Math.min(...heights) - 0.5,
        high: Math.max(...heights) + 0.5,
        home: HOME,
      },
    };
  }, [of]);
  return (
    <div class="hears">
      {of.map(({ says }, i) => (
        <Hear key={says[1]} says={says} line={lines[i]!} scale={scale} />
      ))}
    </div>
  );
}

function Hear(props: {
  says: Both;
  line: readonly VoicePoint[];
  scale: { longest: number; low: number; high: number; home: number };
}) {
  const { says, line, scale } = props;
  const stage = useStage();
  const isOn = stage.at >= 0;
  const seconds = lengthOf(line);
  const hear = () => {
    if (isOn) return stage.stop();
    const { sampleRate, currentTime } = audio();
    const when = currentTime + 0.05;
    const higher = line.map((point) => ({ ...point, midi: point.midi + UP }));
    const target = stage.open();
    playSamples(toneOf(higher, seconds, sampleRate), sampleRate, { when, target, gain: 0.5 });
    stage.light(when, [0], seconds);
  };
  return (
    <button
      type="button"
      class={`hear${isOn ? ' on' : ''}`}
      aria-pressed={isOn}
      style={{ '--long': seconds, '--share': seconds / scale.longest }}
      onClick={hear}
      data-testid="hear-word"
    >
      <Named of={says} />
      <span class="hear-shape">
        <SmallLine points={line} seconds={seconds} {...scale} />
      </span>
    </button>
  );
}

export function ByEar() {
  return (
    <>
      <Lines of={['روی هر شکل بزن تا صداش رو بشنوی.', 'Press a drawing to hear it.']} />
      <dl class="by-ear" data-testid="by-ear">
        {WORDS.map(({ name, says, sounds, more }) => (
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
              {sounds.length > 0 && <Sounds of={sounds} />}
              {more && (
                <a class="more-of-it" href={href(`why/${more.lesson}`)}>
                  <Named of={more.says} />
                </a>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <Lines
        class="small muted"
        of={[
          'این صدای ساده رو خود اپ می‌سازه. صدای خواننده رو توی جمله‌ها می‌شنوی.',
          'The app makes this plain tone itself. The voice of a singer is in the phrases.',
        ]}
      />
    </>
  );
}
