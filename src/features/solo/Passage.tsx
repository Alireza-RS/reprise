// Passages of the openings, in the singer's own voice, as the lessons show them:
// one with the shape of its line and its words as they come, or some side by
// side on one scale, to be told apart. Until an opening has been fetched there
// is only the button, and what is said of its size.

import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { digits, named, type Both, type Verse } from '../../app/farsi';
import { passageOf } from '../../engine/solo/places';
import { within, type Span } from '../../engine/solo/phrases';
import { Beyt, Lines, Named, spoken, useSpoken } from '../../ui/farsi';
import { listed } from '../../app/format';
import { isHis } from '../../engine/solo/his';
import { SignButton } from '../../ui/Sign';
import { His } from './Credit';
import type { Daramad } from './daramad';
import { DidNotWork, OnItsWay } from './fetching';
import { PhrasePicture, SmallLine, withEveryBeat, type Said } from './Picture';
import { useScrub } from './scrub';
import { useLatest, useSounding, type Sounding } from './sounding';
import { isAway, useTake, type Take } from './takes';
import { FROM_THE_START, GO_ON, HALT, inMB, LISTEN, NOT_HERE } from './words';

/** What has to be said of the openings that a part of a page needs: how much is fetched, how far that has come, or why it did not work, and whose voice it is. */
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
            `بار اول ${named(away.map(({ title }) => title[0]))} دانلود می‌شه (${fa}). بعد همیشه همین‌جاست.`,
            `Downloaded the first time (${en}): ${listed(away.map(({ title }) => title[1]))}. After that always here.`,
          ]}
        />
      )}
      {each.some(({ from }) => isHis(from)) && <His />}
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

/** The one button that makes the voice sound, halts it, and lets it go on. Beside it, once there is a way back, the one to its beginning. */
export function Listen(props: {
  of: Sounding;
  /** Makes it sound, while there is nothing yet. */
  hear: () => void;
  /** What will be heard, where that has to be said. */
  says?: Both;
  isMain?: boolean;
}) {
  const { of, hear, says, isMain = true } = props;
  const spoken = useSpoken();
  const isOn = of.on !== null;
  const common = {
    class: isMain && !of.isRunning ? 'primary' : '',
    'aria-pressed': of.isRunning,
    onClick: !isOn ? hear : of.isHalted ? of.goOn : of.halt,
    'data-testid': 'demo-play',
  };
  return (
    <span class="listen">
      <SignButton
        {...common}
        sign={of.isRunning ? 'pause' : 'play'}
        says={spoken(!isOn ? LISTEN : of.isHalted ? GO_ON : HALT)}
        words={!isOn && says && <Named of={says} />}
      />
      {isOn && (
        <SignButton
          class="quiet"
          onClick={of.again}
          sign="start"
          says={spoken(FROM_THE_START)}
          data-testid="demo-again"
        />
      )}
    </span>
  );
}

/** The mark that runs over a drawing, exactly where the voice is. The drawing begins at `from` and is so many seconds wide. */
export function NowMark({ of, from, wide }: { of: Sounding; from: number; wide: number }) {
  const mark = useRef<HTMLElement>(null);
  const { at, isThere } = of;
  useLayoutEffect(() => {
    if (!isThere) return;
    return withEveryBeat((seen) => {
      const share = ((at(seen) ?? from) - from) / wide;
      mark.current?.style.setProperty(
        'left',
        `${(100 * Math.min(1, Math.max(0, share))).toFixed(2)}%`,
      );
    });
  }, [isThere, from, wide]);
  return isThere ? <i class="now-mark" ref={mark} /> : null;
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
  /** Its words piece by piece, under the line. */
  said?: readonly Said[];
  /** How slow it can be made. */
  speeds?: readonly number[];
}) {
  const { of, span, sung, said, speeds = [] } = props;
  const { take } = useTake(of);
  const [speed, setSpeed] = useState(1);
  const voice = useSounding();
  const phrase = useMemo(() => take && passageOf(take.known, span), [take, ...span]);
  const word = useLatest(voice, sung?.begins ?? NOTHING);
  const hear = (how = speed, from?: number, isHeld = false) =>
    voice.play('it', of, span, { speed: how, from, isHeld });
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
          isHalted={voice.isHalted}
          onHear={(ms, isHeld) => hear(speed, span[0] + ms / 1000, isHeld)}
          said={said}
          isWhole
        />
      )}
      <div class="row">
        <Listen of={voice} hear={() => hear()} />
        <Speeds
          of={speeds}
          now={speed}
          onPick={(next) => {
            setSpeed(next);
            // (Slowed in the middle it goes on from there.)
            hear(next, voice.at(performance.now()) ?? undefined, voice.isHalted);
          }}
        />
      </div>
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

/**
 * A button with the line of a voice on it. The first press chooses it, and it is heard from its beginning.
 * After that a press on the line is one on a place in it. Drawn along it, a finger always chooses a place.
 */
export function Drawing(
  props: Omit<JSX.IntrinsicElements['button'], 'type' | 'onClick'> & {
    isOn: boolean;
    press: () => void;
    put: (share: number, isHeld: boolean) => void;
    /** Only this part of it is the drawing. */
    part?: string;
  },
) {
  const { isOn, press, put, part, ...rest } = props;
  const scrub = useScrub(
    (share, isHeld) => (isOn || isHeld ? put(share, isHeld) : press()),
    press,
    part,
  );
  return <button {...rest} type="button" {...scrub} />;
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
  const hear = (k: number, how = speed, from?: number, isHeld = false) => {
    const { name, of, span } = parts[k]!;
    setLast(k);
    voice.play(name[1], of, span, { speed: how, from, isHeld });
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
            <Drawing
              key={name[1]}
              class={`hear${isOn ? ' on' : ''}${isOn && voice.isRunning ? ' is-running' : ''}`}
              aria-pressed={isOn && voice.isRunning}
              part=".hear-shape"
              isOn={isOn}
              press={() => voice.press(name[1], () => hear(k))}
              put={(share, isHeld) =>
                hear(k, speed, span[0] + Math.min(seconds, share * scale.longest), isHeld)
              }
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
            </Drawing>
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
              hear(last, next, voice.at(performance.now()) ?? undefined, voice.isHalted);
            }}
          />
        </div>
      )}
      <Missing of={voice} />
      {!isSaid && <Fetched all={parts.map(({ of }) => of)} />}
    </>
  );
}
