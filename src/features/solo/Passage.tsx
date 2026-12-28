// Passages of the openings, in the singer's own voice, as the lessons show them:
// one with the shape of its line and its words as they come, or some side by
// side on one scale, to be told apart. Until an opening has been fetched there
// is only the button, and what is said of its size.

import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { digits, named, type Both, type Verse } from '../../app/farsi';
import { passageOf } from '../../engine/solo/places';
import { within, type Span } from '../../engine/solo/phrases';
import { Beyt, Lines, Named, spoken } from '../../ui/farsi';
import type { Daramad } from './daramad';
import { DidNotWork, OnItsWay } from './fetching';
import { PhrasePicture, SmallLine, withEveryBeat } from './Picture';
import { useLatest, useSounding, type Sounding } from './sounding';
import { isAway, useTake, type Take } from './takes';
import { inMB, LISTEN, NOT_HERE, STOP } from './words';

/** What has to be said of the openings that a part of a page needs: how much is fetched, how far that has come, or why it did not work. */
export function Fetched({ all }: { all: readonly Daramad[] }) {
  const each = [...new Set(all)];
  const away = each.filter(isAway);
  const [fa, en] = inMB(Number(away.reduce((sum, { size }) => sum + size, 0).toFixed(1)));
  return (
    <>
      {each.map((one) => (
        <Fetching key={one.from} one={one} />
      ))}
      {away.length > 0 && (
        <Lines
          class="small muted"
          of={[
            `بار اول ${away.length > 1 ? 'درآمدهای' : 'درآمد'} ${named(away.map(({ name }) => name[0]))} دانلود می‌شه (${fa}). بعد همیشه همین‌جاست.`,
            `The first time the ${away.length > 1 ? 'daramads' : 'daramad'} of ${away.map(({ name }) => name[1]).join(' and ')} ${away.length > 1 ? 'are' : 'is'} downloaded (${en}). After that ${away.length > 1 ? 'they are' : 'it is'} always here.`,
          ]}
        />
      )}
    </>
  );
}

function Fetching({ one }: { one: Daramad }) {
  const { take, coming, said, isKept } = useTake(one);
  if (take) return null;
  if (said) return <DidNotWork said={said} />;
  // (What is only opened from this device is there in a moment.)
  if (!coming || (isKept && coming.share === null)) return null;
  return <OnItsWay one={one} {...coming} />;
}

export const Missing = ({ of }: { of: Sounding }) =>
  of.isMissing ? (
    <div class="note-box bad" data-testid="solo-missing">
      <Lines of={NOT_HERE} />
    </div>
  ) : null;

/** The one button that makes the voice sound, and stops it. */
export function Listen(props: {
  isOn: boolean;
  onClick: () => void;
  /** What it says while all is quiet. */
  says?: Both;
  isMain?: boolean;
}) {
  const { isOn, onClick, says = LISTEN, isMain = true } = props;
  return (
    <button
      type="button"
      class={isMain && !isOn ? 'primary' : ''}
      aria-pressed={isOn}
      onClick={onClick}
      data-testid="demo-play"
    >
      <Named of={isOn ? STOP : says} />
    </button>
  );
}

/** The mark that runs over a drawing, exactly where the voice is. The drawing begins at `from` and is so many seconds wide. */
export function NowMark({ of, from, wide }: { of: Sounding; from: number; wide: number }) {
  const mark = useRef<HTMLElement>(null);
  const { at, isRunning } = of;
  useLayoutEffect(() => {
    if (!isRunning) return;
    return withEveryBeat((seen) => {
      const share = ((at(seen) ?? from) - from) / wide;
      mark.current?.style.setProperty(
        'left',
        `${(100 * Math.min(1, Math.max(0, share))).toFixed(2)}%`,
      );
    });
  }, [isRunning, from, wide]);
  return isRunning ? <i class="now-mark" ref={mark} /> : null;
}

// ---- one passage --------------------------------------------------------------------------

/** A line of a poem as it is sung: when each of its words begins, in seconds of the recording. */
export interface SungVerse {
  verse: Verse;
  begins: readonly number[];
}

const SAID: Record<number, Both> = {
  1: ['عادی', 'As it is'],
  0.5: ['نصف سرعت', 'Half as fast'],
  0.25: ['۴ برابر آهسته‌تر', '4 times as slow'],
};
/** (So that nothing is made anew where there is nothing.) */
const NOTHING: readonly number[] = [];
export const NONE = () => [];

/** What a picture of a phrase wants to know: how far into it the voice is, in ms. */
export const msFrom =
  ({ at }: Sounding, from: number) =>
  (when: number): number | null => {
    const now = at(when);
    return now === null ? null : (now - from) * 1000;
  };

/** How slow it is to be heard: a button for each speed. */
const Speeds = (props: { of: readonly number[]; now: number; onPick: (speed: number) => void }) => (
  <>
    {props.of.map((one) => (
      <button
        key={one}
        type="button"
        class={`chip${one === props.now ? ' on' : ''}`}
        aria-pressed={one === props.now}
        onClick={() => props.onPick(one)}
        data-testid={`speed-${one}`}
      >
        <Named of={SAID[one]!} />
      </button>
    ))}
  </>
);

export function Passage(props: {
  of: Daramad;
  span: Span;
  sung?: SungVerse;
  /** How slow it can be made. */
  speeds?: readonly number[];
}) {
  const { of, span, sung, speeds = [] } = props;
  const { take } = useTake(of);
  const [speed, setSpeed] = useState(1);
  const voice = useSounding();
  const phrase = useMemo(() => take && passageOf(take.known, span), [take, ...span]);
  const word = useLatest(voice, sung?.begins ?? NOTHING);
  const hear = (how: number) => voice.play('it', of, span, { speed: how });
  return (
    <>
      {sung && <Beyt of={sung.verse} now={word} isBare />}
      {take && phrase && (
        <PhrasePicture
          phrase={phrase}
          rungs={take.known.rungs}
          home={take.known.home}
          mine={NONE}
          at={msFrom(voice, span[0])}
          isRunning={voice.isRunning}
          isWhole
        />
      )}
      <div class="row">
        <Listen
          isOn={voice.on !== null}
          onClick={() => (voice.on === null ? hear(speed) : voice.stop())}
        />
        <Speeds
          of={speeds}
          now={speed}
          onPick={(next) => {
            setSpeed(next);
            hear(next);
          }}
        />
      </div>
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

// ---- some of them side by side ------------------------------------------------------------

export interface Part {
  name: Both;
  of: Daramad;
  span: Span;
}

/** How far the drawings reach over the highest and under the lowest of what is sung, in semitones. */
const ROOM = 0.7;

/** What of a recording is drawn small: its line, counted from its home note. */
const lineIn = ({ known: { line, home } }: Take, span: Span) =>
  within(line, span).map(({ ms, midi, level }) => ({
    ms: ms - span[0] * 1000,
    midi: midi - home,
    level,
  }));

/** Passages of one or two openings, each a button with its drawing on it. All of them are drawn on one scale, with their home notes at one height. */
export function Beside(props: {
  parts: readonly Part[];
  /** What is downloaded for it is said elsewhere. */
  isSaid?: boolean;
  /** How slow they can be made. */
  speeds?: readonly number[];
}) {
  const { parts, isSaid = false, speeds = [] } = props;
  const [speed, setSpeed] = useState(1);
  /** The one that was heard last: another speed is for that one. */
  const [last, setLast] = useState(0);
  const voice = useSounding();
  const hear = (k: number, how: number) => {
    const { name, of, span } = parts[k]!;
    setLast(k);
    voice.play(name[1], of, span, { speed: how });
  };
  const [first, second] = [...new Set(parts.map(({ of }) => of))];
  const [a, b] = [useTake(first!), useTake(second ?? first!)];
  const drawn = useMemo(() => {
    const lines = parts.map(({ of, span }) => {
      const { take } = of === first ? a : b;
      return take ? lineIn(take, span) : null;
    });
    const heights = lines
      .flatMap((line) => line ?? [])
      .map(({ midi }) => midi)
      .sort((x, y) => x - y);
    const share = (part: number) => heights[Math.floor(part * (heights.length - 1))] ?? 0;
    return {
      lines,
      longest: Math.max(...parts.map(({ span: [from, to] }) => to - from)),
      low: Math.min(0, share(0.005)) - ROOM,
      high: Math.max(0, share(0.995)) + ROOM,
    };
  }, [parts, a.take, b.take]);
  const { lines, ...scale } = drawn;
  return (
    <>
      <div class="hears">
        {parts.map(({ name, of, span }, k) => {
          const [isOn, seconds, line] = [voice.on === name[1], span[1] - span[0], lines[k]];
          return (
            <button
              key={name[1]}
              type="button"
              class={`hear${isOn ? ' on' : ''}`}
              aria-pressed={isOn}
              onClick={() => (isOn ? voice.stop() : hear(k, speed))}
              data-testid="hear-word"
            >
              <Named of={name} />
              <span class="hear-shape">
                {line ? (
                  <>
                    <SmallLine points={line} seconds={seconds} {...scale} home={0} />
                    {isOn && <NowMark of={voice} from={span[0]} wide={scale.longest} />}
                  </>
                ) : (
                  <span class="no-shape" aria-label={spoken(inMB(of.size))}>
                    {digits(seconds.toFixed(0))} ثانیه
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {speeds.length > 0 && (
        <div class="row">
          <Speeds
            of={speeds}
            now={speed}
            onPick={(next) => {
              setSpeed(next);
              hear(last, next);
            }}
          />
        </div>
      )}
      <Missing of={voice} />
      {!isSaid && <Fetched all={parts.map(({ of }) => of)} />}
    </>
  );
}
