// What every page about singing uses: the way to the microphone, the learner's
// range as a picture, and the result brought into view.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { showWhole } from '../../app/host';
import { micTrouble } from '../../app/micwords';
import { prefs } from '../../app/state';
import { micState, startMic } from '../../audio/mic';
import { noteName } from '../../engine/music/notes';
import type { VoiceRange } from '../../engine/voice/range';
import { Lines, Named } from '../../ui/farsi';
import { rangeWords } from './words';

const NEEDED: Both = [
  'برای خواندن، میکروفن باید گوش بدهد.',
  'For singing the app listens through the microphone.',
];
const STAYS: Both = [
  'صدایت همین‌جا روی دستگاه خودت سنجیده می‌شود و هیچ‌جا فرستاده نمی‌شود.',
  'It works out the pitch on this device. Nothing you sing is sent anywhere.',
];

/** Shows what is inside once the microphone listens. Until then, the button that switches it on. */
export function MicGate(props: {
  children?: ComponentChildren;
  /** There is something to do on the page without it, and this is only the door to the rest. */
  isAside?: boolean;
}) {
  const state = micState.value;
  // Where it has worked before, the device most likely lets it without asking again.
  useEffect(() => {
    if (prefs.value.micOk) void startMic();
  }, []);
  if (state === 'on') return <>{props.children}</>;
  const isRefused = state !== 'off' && state !== 'asking';
  const { isAside } = props;
  return (
    <div class="drill mic-gate" data-testid="mic-gate" data-state={state}>
      {isAside ? (
        <Lines class="small muted" of={[`${NEEDED[0]} ${STAYS[0]}`, `${NEEDED[1]} ${STAYS[1]}`]} />
      ) : (
        <>
          <Lines class="prompt" of={NEEDED} />
          <Lines class="small" of={STAYS} />
        </>
      )}
      {isRefused && (
        <div class="note-box bad left">
          <Lines of={micTrouble(state)} />
        </div>
      )}
      <button
        type="button"
        class={isAside ? '' : 'primary big'}
        disabled={state === 'asking'}
        onClick={() => void startMic()}
        data-testid="gate-start"
      >
        <Named
          of={
            state === 'asking'
              ? ['منتظر میکروفن…', 'Waiting for the microphone…']
              : ['میکروفن را روشن کن', 'Switch the microphone on']
          }
        />
      </button>
    </div>
  );
}

/**
 * Once a try has been judged, brings the picture of the voice and what is said
 * about it into view together, on a screen that has room for both. Where it has
 * not, the picture comes first.
 */
export function useResultInView(isJudged: boolean) {
  const drill = useRef<HTMLDivElement>(null);
  const picture = () => drill.current?.querySelector<HTMLElement>('.words.is-line, .voice-graph');
  useEffect(() => {
    const result = drill.current?.querySelector<HTMLElement>('.verdict')?.parentElement;
    const seen = picture();
    if (isJudged && seen && result) showWhole(seen, result);
  }, [isJudged]);
  return {
    drill,
    /** Brings the picture back into view, for somebody who wants to watch it again. */
    showPicture: () => {
      const seen = picture();
      if (seen) showWhole(seen, seen);
    },
  };
}

/** The learner's range as last measured, or null. */
export const rangeOf = (voice = prefs.value.voice): VoiceRange | null =>
  voice && { low: voice.low, high: voice.high };

const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
const whitesBelow = (midi: number) => {
  let count = 0;
  for (let m = 0; m < midi; m += 1) if (!isBlack(m)) count += 1;
  return count;
};

/** A strip of piano keys with the range marked on it, and beneath it how much of that a tune needs. */
export function RangeStrip(props: { range: VoiceRange; tune?: VoiceRange; tuneName?: string }) {
  const { range, tune, tuneName } = props;
  // Whole octaves, from a C to a C, and never fewer than three of them: a range looks as wide as it is.
  const least = Math.min(range.low, tune?.low ?? 99, 48);
  const most = Math.max(range.high, tune?.high ?? 0, 72);
  const from = 12 * Math.floor(least / 12);
  const to = Math.max(from + 36, 12 * Math.ceil(most / 12));
  const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const start = whitesBelow(from);
  const [white, high] = [10, 34];
  const left = (midi: number) =>
    isBlack(midi) ? (whitesBelow(midi) - start) * white - 3 : (whitesBelow(midi) - start) * white;
  const right = (midi: number) => left(midi) + (isBlack(midi) ? 6 : white);
  const width = right(to);
  const isIn = (midi: number, r: VoiceRange) => midi >= r.low && midi <= r.high;
  const says =
    `Your easy range on a keyboard: ${rangeWords(range)}.` +
    (tune
      ? ` ${tuneName ?? 'The tune'} needs ${noteName(tune.low)} to ${noteName(tune.high)}.`
      : '');
  return (
    <svg
      class="range-strip"
      viewBox={`-1 -1 ${width + 2} ${high + (tune ? 20 : 11)}`}
      role="img"
      aria-label={says}
      data-testid="range-strip"
      data-low={range.low}
      data-high={range.high}
    >
      {[false, true].map((black) =>
        all
          .filter((midi) => isBlack(midi) === black)
          .map((midi) => (
            <rect
              class={`${black ? 'black' : 'white'}${isIn(midi, range) ? ' in' : ''}`}
              x={left(midi)}
              y={0}
              width={right(midi) - left(midi)}
              height={black ? high * 0.6 : high}
            />
          )),
      )}
      {all
        .filter((midi) => midi % 12 === 0 && midi < to)
        .map((midi) => (
          <text x={left(midi) + white / 2} y={high + 8}>
            {noteName(midi)}
          </text>
        ))}
      {tune && (
        <path
          class="tune"
          d={`M${left(tune.low)} ${high + 11}v3H${right(tune.high)}v-3`}
          data-low={tune.low}
          data-high={tune.high}
        />
      )}
    </svg>
  );
}
