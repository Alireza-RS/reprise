// A line of a poem taken apart into its syllables, the way children learn it at
// school. Said aloud, there are only two kinds of them, short and long, and
// their order is the metre. Sung, the short ones stay as short as they were,
// and the long ones last for as long as the singer likes.

import { useMemo, useState } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import type { Span } from '../../engine/solo/phrases';
import { Choice } from '../../ui/demos/kit';
import { Named, spoken } from '../../ui/farsi';
import type { Daramad } from './daramad';
import { Fetched, Listen, Missing } from './Passage';
import { useLatest, useSounding } from './sounding';

/** One that is too long for a long one counts as a long one with a short one after it. */
export type Weight = 'short' | 'long' | 'both';
export interface Syllable {
  text: string;
  weight: Weight;
  /** When it begins, in seconds of the recording, and for how long it is sung. */
  at: number;
  seconds: number;
}

/** So much room each takes that is said: a long one takes twice as much as a short one. */
const WIDE: Record<Weight, number> = { short: 1, long: 2, both: 3 };
/** The same foot in both halves of a line stands in one block, so that a narrow page can put the blocks under each other. */
const signs = (weight: Weight): ('short' | 'long')[] =>
  weight === 'both' ? ['long', 'short'] : [weight];

/** The feet of a line: which syllables of each half fill one, by how much room there is in it. */
function feetOf(half: readonly Syllable[], feet: readonly number[]): Syllable[][] {
  const out: Syllable[][] = [];
  let at = 0;
  for (const room of feet) {
    const foot: Syllable[] = [];
    let used = 0;
    while (used < room && at < half.length) {
      foot.push(half[at]!);
      used += WIDE[half[at]!.weight];
      at += 1;
    }
    out.push(foot);
  }
  return out;
}

/** Both halves of a line over each other, with the short and the long between them. */
export function Metre(props: {
  halves: readonly [readonly Syllable[], readonly Syllable[]];
  /** How much room each foot has, counted in short ones. */
  feet: readonly number[];
}) {
  const { halves, feet } = props;
  const [above, below] = halves.map((half) => feetOf(half, feet)) as [Syllable[][], Syllable[][]];
  const row = (foot: readonly Syllable[]) =>
    foot.map(({ text, weight }, k) => (
      <span key={k} class="syllable" style={{ gridColumn: `span ${WIDE[weight]}` }}>
        {text}
      </span>
    ));
  return (
    <div class="metre" lang="fa" dir="rtl">
      {above.map((foot, k) => (
        <div class="foot" key={k} style={{ '--room': feet[k]! }}>
          {row(foot)}
          {foot
            .flatMap(({ weight }) => signs(weight))
            .map((sign, i) => (
              <i key={i} class={sign} style={{ gridColumn: `span ${WIDE[sign]}` }} />
            ))}
          {row(below[k]!)}
        </div>
      ))}
    </div>
  );
}

const SECONDS: Both = ['ثانیه', 's'];

/** Each syllable of a line as a bar, as long as it is sung. */
export function Syllables(props: {
  of: Daramad;
  parts: readonly { name: Both; span: Span; syllables: readonly Syllable[] }[];
}) {
  const { of, parts } = props;
  const [chosen, choose] = useState(0);
  const voice = useSounding();
  const { span, syllables } = parts[chosen]!;
  const begins = useMemo(() => syllables.map(({ at }) => at), [chosen]);
  const now = useLatest(voice, begins);
  const most = Math.max(...parts.flatMap((part) => part.syllables.map(({ seconds }) => seconds)));
  return (
    <>
      <Choice
        label={spoken(['کدوم نیمه', 'Which half'])}
        options={parts.map(({ name }, k) => ({ value: k, label: <Named of={name} /> }))}
        value={chosen}
        onPick={(next) => {
          voice.stop();
          choose(next);
        }}
      />
      <ol class="syllables" lang="fa" dir="rtl" data-testid="syllables">
        {syllables.map(({ text, weight, seconds }, k) => (
          <li key={k} class={`${weight}${k === now ? ' now' : ''}`}>
            <span class="syllable">{text}</span>
            <i style={{ '--share': seconds / most }} />
            <span
              class="long-for"
              aria-label={spoken([
                `${digits(seconds.toFixed(1))} ${SECONDS[0]}`,
                `${seconds.toFixed(1)} ${SECONDS[1]}`,
              ])}
            >
              {digits(seconds.toFixed(1))}
            </span>
          </li>
        ))}
      </ol>
      <Listen
        isOn={voice.on !== null}
        onClick={() => (voice.on === null ? voice.play('it', of, span) : voice.stop())}
      />
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}
