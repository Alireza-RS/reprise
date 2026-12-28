// Whatever somebody says into the microphone, taken apart into the two things a
// mouth can make: a note, where the vocal folds open and close evenly, with how
// many times a second they do; and the sound of air, where they do not.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import { micTrouble } from '../../app/micwords';
import { micState, onMicFrame, startMic } from '../../audio/mic';
import { midiToHz } from '../../engine/music/pitch';
import { middle } from '../../engine/voice/line';
import { pathOf, withEveryBeat } from '../../features/solo/Picture';
import { isOwn, useHearing } from '../../features/voice/hearing';
import { Lines, Named, spoken } from '../farsi';
import { takeOver } from './kit';

/** So much of the time is in the picture, in ms, and so wide and high is it. */
const SHOWN = 6000;
const [WIDE, TALL] = [360, 110];
/** The line lies between these heights: from a very low voice to a very high one, in keys of a piano. */
const [LOW, HIGH] = [38, 76];
/** A sound is as much louder than the room, and never softer than this. */
const LOUDER = 3;
const SOFTEST = 0.0006;
/** What a moment was is known so many ms later. */
const LATER = 110;
/** Air is counted in pieces of so many ms, and drawn as bands. */
const PIECE = 45;

/** What was heard last: a note, by how many times a second the folds opened, or only air. */
type Heard = { hz: number } | 'air' | null;

const SAY: Both = [
  'حالا یه صدا دربیار، مثلا «سسسس» یا «آآآآ».',
  'Now make a sound, for instance “ssss” or “aaaa”.',
];
const AIR: Both = ['فقط هواست. نت نداره.', 'Only air. It has no note.'];
const noteOf = (hz: number): Both => [
  `نت داره: تارهای صوتیت توی هر ثانیه حدود ${digits(hz)} بار باز و بسته می‌شن.`,
  `It has a note: your vocal folds open and close about ${hz} times a second.`,
];

export function Throat() {
  const [isOn, setOn] = useState(false);
  const [heard, setHeard] = useState<Heard>(null);
  const line = useRef<SVGPathElement>(null);
  const bands = useRef<SVGPathElement>(null);
  const live = useRef({
    /** When there was a sound louder than the room, and which of those moments had no note. */
    loud: [] as number[],
    air: [] as number[],
    room: Infinity,
    told: 0,
  }).current;
  const [off] = useState(() => () => setOn(false));
  const hearing = useHearing((all, now) => {
    if (!isOn) return;
    const { points } = all;
    const isNote = (ms: number) => points.some((point) => Math.abs(point.ms - ms) < 30);
    while (live.loud.length > 0 && live.loud[0]! < now - LATER) {
      const ms = live.loud.shift()!;
      if (!isNote(ms) && ms - (live.air.at(-1) ?? -Infinity) >= PIECE) live.air.push(ms);
    }
    while (live.air.length > 0 && live.air[0]! < now - SHOWN) live.air.shift();
    if (now - live.told < 150) return;
    live.told = now;
    const own = points.filter(({ ms }) => ms > now - 260);
    const air = live.air.filter((ms) => ms > now - 330).length;
    if (own.length >= 8) setHeard({ hz: Math.round(midiToHz(middle(own.map((p) => p.midi)))) });
    else if (air >= 3) setHeard('air');
  });
  useLayoutEffect(
    () =>
      onMicFrame(({ samples, t, audioTime }) => {
        if (isOwn(audioTime)) return;
        // (The difference from one sample to the next: the hiss of an s is all high, and the hum of a room low.)
        let sum = 0;
        for (let i = 1; i < samples.length; i += 1) sum += (samples[i]! - samples[i - 1]!) ** 2;
        const level = Math.sqrt(sum / samples.length);
        live.room = Math.min(level, live.room * 1.004);
        if (level > Math.max(SOFTEST, LOUDER * live.room)) live.loud.push(t);
      }),
    [],
  );
  useLayoutEffect(() => {
    if (!isOn) return;
    return withEveryBeat((now) => {
      const x = (ms: number) => WIDE * (1 - (now - ms) / SHOWN);
      const y = (midi: number) =>
        TALL * (1 - (Math.min(HIGH, Math.max(LOW, midi)) - LOW) / (HIGH - LOW));
      const points = hearing.points.filter(({ ms }) => ms > now - SHOWN);
      line.current?.setAttribute('d', pathOf(points, x, y));
      // (Each reaches a little into the next, so that they are seen as one.)
      const air = live.air.map(
        (ms) => `M${x(ms - 0.6 * PIECE).toFixed(1)} 0V${TALL}H${x(ms + 0.6 * PIECE).toFixed(1)}V0Z`,
      );
      bands.current?.setAttribute('d', air.join(''));
    });
  }, [isOn]);
  const begin = async () => {
    if (micState.value !== 'on' && !(await startMic())) return;
    takeOver(off);
    hearing.clear();
    Object.assign(live, { loud: [], air: [], room: Infinity });
    setHeard(null);
    setOn(true);
  };
  const mic = micState.value;
  const isRefused = mic === 'denied' || mic === 'unavailable' || mic === 'error';
  return (
    <div
      class="throat"
      data-testid="throat"
      data-heard={heard === null ? '' : heard === 'air' ? 'air' : heard.hz}
    >
      {isOn && (
        <>
          <svg
            viewBox={`0 0 ${WIDE} ${TALL}`}
            role="img"
            aria-label={spoken(['نمودار صدای تو', 'The graph of your voice'])}
          >
            <path class="sg-gap" ref={bands} />
            <path class="sg-line" ref={line} />
          </svg>
          <div class="throat-says" role="status">
            <Lines of={heard === null ? SAY : heard === 'air' ? AIR : noteOf(heard.hz)} />
          </div>
        </>
      )}
      <button
        type="button"
        class={isOn ? '' : 'primary'}
        aria-pressed={isOn}
        onClick={() => (isOn ? off() : void begin())}
        data-testid="throat-turn"
      >
        <Named
          of={isOn ? ['بسه', 'That is enough'] : ['میکروفن رو روشن کن', 'Turn on the microphone']}
        />
      </button>
      {!isOn && isRefused && (
        <div class="note-box bad left">
          <Lines of={micTrouble(mic)} />
        </div>
      )}
    </div>
  );
}
