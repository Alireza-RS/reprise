// A whole avaz at one look: everything that is sung on one breath is a piece of
// line, as long as it lasts, and between two of them there is as much room as
// there is silence. Each can be pressed. This is the map by which the lessons
// show the way, and every recording that somebody opens gets the same one.

import { useMemo, useRef, useState } from 'preact/hooks';
import { clock, digits, type Both } from '../../app/farsi';
import { useBoxSize } from '../../app/hooks';
import {
  breathsIn,
  endsAt,
  placesOf,
  silenceIn,
  type Breath,
  type Place,
  type Stretch,
  type Where,
} from '../../engine/solo/places';
import { within } from '../../engine/solo/phrases';
import { Lines, Named, spoken } from '../../ui/farsi';
import { ToLesson } from './Course';
import { Drawing, Listen, Missing, NowMark } from './Passage';
import { SmallLine } from './Picture';
import { useLatest, useSounding, type Sounding } from './sounding';
import type { Take } from './takes';
import { keysIn, STOP } from './words';

/** So many letters wide is a second. */
const SECOND = 0.8;
/** No breath is narrower than this: its number has to fit, and a finger. */
const LEAST = 2.3;
/** How far the drawings reach over the highest and under the lowest of what is sung, in semitones. */
const ROOM = 0.8;

const tenths = (much: number): number => Number(much.toFixed(1));

export const breathsOfTake = ({ solo, known }: Take): Breath[] => breathsIn(known, solo.seconds);

const IN_IT: Both = ['توی تیکه‌ت', 'in your stretch'];

/** All breaths of a recording in rows, as time runs: from left to right. */
export function BreathRows(props: {
  take: Take;
  breaths: readonly Breath[];
  /** The one that sounds, counted from 0, or -1, and what it sounds through. */
  now: number;
  voice: Sounding;
  /** Without a place in it, in seconds of the recording, it is heard from its beginning. */
  onHear: (k: number, from?: number, isHeld?: boolean) => void;
  /** Those that stand out. */
  marked?: (breath: Breath, k: number) => boolean;
  /** What a screen reader says of the ones that stand out. */
  says?: Both;
  /** Only these of them are meant, from the first to the last: one band, closed at both ends. */
  stretch?: Stretch;
}) {
  const { take, breaths, now, voice, onHear, marked, says, stretch } = props;
  const box = useRef<HTMLDivElement>(null);
  const { width, unit } = useBoxSize(box);
  const { line, home } = take.known;
  const scale = useMemo(() => {
    const heights = breaths.flatMap(({ notes }) => notes.map(({ midi }) => midi));
    return { low: Math.min(home, ...heights) - ROOM, high: Math.max(home, ...heights) + ROOM };
  }, [breaths]);
  const lines = useMemo(
    () =>
      breaths.map(({ span }) =>
        within(line, span).map((point) => ({ ...point, ms: point.ms - span[0] * 1000 })),
      ),
    [breaths],
  );
  const rows: { k: number; before: number; wide: number }[][] = [];
  let used = Infinity;
  for (const [k, { span }] of breaths.entries()) {
    const wide = Math.min(width, Math.max(LEAST, (span[1] - span[0]) * SECOND) * unit);
    const before = k === 0 ? 0 : (span[0] - breaths[k - 1]!.span[1]) * SECOND * unit;
    if (used + before + wide > width) {
      rows.push([]);
      used = 0;
    } else used += before;
    rows.at(-1)!.push({ k, before: used === 0 ? 0 : before, wide });
    used += wide;
  }
  return (
    <div class={`breaths${stretch ? ' marking' : ''}`} ref={box} dir="ltr" data-testid="breaths">
      {width > 0 &&
        rows.map((row) => (
          <div class="breath-row" key={row[0]!.k}>
            {row.map(({ k, before, wide }) => {
              const breath = breaths[k]!;
              const seconds = breath.span[1] - breath.span[0];
              const isMarked = marked?.(breath, k) ?? false;
              const isOn = k === now;
              const isIn = stretch !== undefined && k >= stretch[0] && k <= stretch[1];
              const also = isIn ? IN_IT : isMarked ? says : undefined;
              const looks = [
                'breath',
                isOn && 'on',
                isMarked && 'marked',
                isIn && 'inside',
                k === stretch?.[0] && 'begins',
                k === stretch?.[1] && 'ends',
              ];
              return (
                <Drawing
                  key={k}
                  class={looks.filter(Boolean).join(' ')}
                  aria-pressed={isOn && voice.isRunning}
                  aria-label={spoken([
                    `نفس ${digits(k + 1)}، ${digits(tenths(seconds))} ثانیه${also ? `، ${also[0]}` : ''}`,
                    `Breath ${k + 1}, ${tenths(seconds)} seconds${also ? `, ${also[1]}` : ''}`,
                  ])}
                  style={{
                    width: `${wide}px`,
                    marginLeft: `${before}px`,
                    ...(isIn ? { '--before': `${before}px` } : {}),
                  }}
                  isOn={isOn}
                  press={() => onHear(k)}
                  put={(share, isHeld) => onHear(k, breath.span[0] + share * seconds, isHeld)}
                  data-testid={`breath-${k + 1}`}
                >
                  <span class="breath-number">{digits(k + 1)}</span>
                  <SmallLine
                    points={lines[k]!}
                    seconds={seconds}
                    longest={seconds}
                    {...scale}
                    home={home}
                  />
                  {isOn && <NowMark of={voice} from={breath.span[0]} wide={seconds} />}
                </Drawing>
              );
            })}
          </div>
        ))}
    </div>
  );
}

// ---- the places by which one finds one's way ------------------------------------------------

/** What there is to say of a place, and the lesson that has more of it. */
const ABOUT: Record<Where, { name: Both; says: (much: number) => Both; lesson: string }> = {
  first: {
    name: ['شروع', 'The beginning'],
    says: (much) => [
      `نفس اول، ${digits(tenths(much))} ثانیه. ببین اول از همه روی کدوم نت می‌مونه.`,
      `The first breath, ${tenths(much)} seconds. Listen for the note on which it stays before all others.`,
    ],
    lesson: 'avaz-daramad',
  },
  held: {
    name: ['طولانی‌ترین نت', 'The longest note'],
    says: (much) => [
      `${digits(tenths(much))} ثانیه روی یه نت.`,
      `${tenths(much)} seconds on one note.`,
    ],
    lesson: 'avaz-breath',
  },
  home: {
    name: ['اولین برگشت به نت اصلی', 'Home for the first time'],
    says: () => [
      'اولین نفسی که روی نت اصلی تموم می‌شه.',
      'The first breath that ends on the home note.',
    ],
    lesson: 'avaz-home',
  },
  leaps: {
    name: ['تحریر', 'Tahrir'],
    says: (much) => [
      `بیشترین تحریر: صدا ${digits(much)} بار می‌پره.`,
      `The most tahrir: the voice leaps ${much} times.`,
    ],
    lesson: 'tahrir',
  },
  top: {
    name: ['اوج', 'The peak'],
    says: (much) => [
      `بالاترین نتی که صدا روش می‌مونه: ${digits(keysIn(much))} کلید پیانو بالاتر از نت اصلی.`,
      `The highest note on which the voice stays: ${keysIn(much)} piano keys above the home note.`,
    ],
    lesson: 'avaz-height',
  },
  back: {
    name: ['فرود', 'The way back'],
    says: () => ['راه برگشت، از اوج تا نت اصلی.', 'From the peak down to the home note.'],
    lesson: 'avaz-height',
  },
  last: {
    name: ['آخرش', 'The end'],
    says: (much) => [
      `نفس آخر، ${digits(tenths(much))} ثانیه.`,
      `The last breath, ${tenths(much)} seconds.`,
    ],
    lesson: 'avaz-home',
  },
};

export const ENDS_AT_HOME: Both = ['روی نت اصلی تموم می‌شه', 'ends on the home note'];

/** A longer recording is not shown all at once: so many breaths first, and then the rest if somebody wants it. */
const SOME = 60;

/** The breaths that are shown at first, and the button that brings the others. */
export function useSome(breaths: readonly Breath[]) {
  const [isAll, setAll] = useState(false);
  const shown = useMemo(() => (isAll ? breaths : breaths.slice(0, SOME)), [breaths, isAll]);
  const more = shown.length < breaths.length && (
    <button type="button" class="quiet" onClick={() => setAll(true)} data-testid="more-breaths">
      <Named
        of={[
          `بقیه نفس‌ها (روی هم ${digits(breaths.length)} تا)`,
          `More breaths (${breaths.length} in all)`,
        ]}
      />
    </button>
  );
  return { shown, more };
}
/** What is heard along the map is taken out of the file at once. For more than this, in seconds, a phone has no room. */
export const AT_ONCE = 300;

const ALL = 'all';
const nameOf = ({ where }: Place) => `place/${where}`;

/** The whole of it: how much of it is silence, all of its breaths, and the places by which one finds one's way. */
export function SoloMap({ take, isInLesson = false }: { take: Take; isInLesson?: boolean }) {
  const voice = useSounding();
  const [breaths, places] = useMemo(() => {
    const all = breathsOfTake(take);
    return [all, placesOf(all, take.known.home)];
  }, [take]);
  const { shown, more } = useSome(breaths);
  const begins = useMemo(() => breaths.map(({ span }) => span[0]), [breaths]);
  const passed = useLatest(voice, begins);
  const end = breaths.at(-1)?.span[1] ?? 0;
  /** What comes before a stretch of a recording does not count. */
  const start = take.solo.placed?.span[0] ?? 0;
  const { on } = voice;
  const place = places.find((one) => nameOf(one) === on);
  const now =
    on === ALL ? passed : on?.startsWith('breath/') ? Number(on.slice(7)) : (place?.breath ?? -1);
  const homes = breaths.filter((one) => endsAt(one, take.known.home)).length;
  const silent = Math.round(100 * silenceIn(breaths));
  if (breaths.length === 0) return null;
  return (
    <>
      <Lines
        of={[
          `${digits(breaths.length)} نفس. ${digits(silent)}٪ وقتش سکوته، و ${digits(homes)} نفس روی نت اصلی تموم می‌شه. روی هر نفس بزن تا بشنوی.`,
          `${breaths.length} breaths. Silence takes ${silent}% of the time, and ${homes} of the breaths end on the home note. Press a breath to hear it.`,
        ]}
      />
      <BreathRows
        take={take}
        breaths={shown}
        now={now}
        voice={voice}
        onHear={(k, from, isHeld) =>
          on === ALL
            ? voice.play(ALL, take, [start, end], { from: from ?? breaths[k]!.span[0], isHeld })
            : voice.play(`breath/${k}`, take, breaths[k]!.span, { from, isHeld })
        }
        marked={(one) => endsAt(one, take.known.home)}
        says={ENDS_AT_HOME}
      />
      {more}
      {(end - start <= AT_ONCE || on !== null) && (
        <div class="row">
          <Listen
            of={voice}
            says={['همه‌ش رو با نقشه گوش کن', 'Hear all of it along the map']}
            isMain={isInLesson}
            hear={() => voice.play(ALL, take, [start, end])}
          />
        </div>
      )}
      <Missing of={voice} />
      <ol class="places" data-testid="places">
        {places.map((one) => {
          const { where, span, much } = one;
          const { name, says, lesson } = ABOUT[where];
          const isOn = on === nameOf(one);
          return (
            <li key={where}>
              <button
                type="button"
                class={`place${isOn ? ' on' : ''}`}
                aria-pressed={isOn}
                aria-label={isOn ? spoken(STOP) : spoken(name)}
                onClick={() => (isOn ? voice.stop() : voice.play(nameOf(one), take, span))}
                data-testid={`place-${where}`}
              >
                <Named of={name} />
                <span class="place-at">{clock(span[0] - start)}</span>
              </button>
              <div>
                <Lines of={says(much)} />
                {!isInLesson && <ToLesson id={lesson} />}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
