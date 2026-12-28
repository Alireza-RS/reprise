// The singer stops one step before the end, and the learner sings the note that
// is missing. Whoever finds it carries the home note in the ear: nobody has
// played it to them.

import { useRef, useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { micTrouble } from '../../app/micwords';
import { feedbackSound } from '../../audio/engine';
import { micState, startMic } from '../../audio/mic';
import { middle, type VoicePoint } from '../../engine/voice/line';
import type { Span } from '../../engine/solo/phrases';
import { Lines, Named, useSpoken } from '../../ui/farsi';
import { SignButton } from '../../ui/Sign';
import { useHearing } from '../voice/hearing';
import type { Daramad } from './daramad';
import { Fetched, Listen, Missing } from './Passage';
import { useSounding } from './sounding';
import { useTake } from './takes';
import { AGAIN, apartBy, GO_ON, STOP } from './words';

/** A note has been held once the voice has stayed within so many semitones for so long, in ms. */
const STEADY = 0.35;
const HELD = 650;
/** Nobody has held a note for so long, in ms. */
const PATIENCE = 9000;
/** No further from it than this, in semitones, the home note was found. */
const NEAR = 0.5;

/** The note on which somebody has settled, or null while the voice still moves. */
export function settledOn(points: readonly VoicePoint[]): number | null {
  const last = points.at(-1);
  if (!last) return null;
  const own = points.filter(({ ms }) => ms >= last.ms - HELD);
  // (From the first point on that long, without a real gap in it.)
  if (last.ms - own[0]!.ms < 0.9 * HELD || own.length < HELD / 16) return null;
  const heights = own.map(({ midi }) => midi);
  const note = middle(heights);
  const astray = heights.filter((midi) => Math.abs(midi - note) > STEADY).length;
  return astray <= 0.15 * own.length ? note : null;
}

/** How far a note lies from the home note, in whichever octave it was sung: between six semitones under it and six over it. */
export const besideHome = (midi: number, home: number): number =>
  ((((midi - home + 6) % 12) + 12) % 12) - 6;

const LISTENS: Both = [
  'حالا تو: اون نتی رو که کم داره بخون و نگهش دار، با «آ».',
  'Now you: sing the note that is missing, and hold it, on “ah”.',
];
const RIGHT: Both = [
  'آفرین! خودشه. هیچ‌کس این نت رو برات نزد: توی گوشت بود.',
  'Well done! That is it. Nobody played this note to you: it was in your ear.',
];
const NOBODY: Both = [
  'صدایی نیومد که روی یه نت بمونه. یه کم بلندتر بخون، و چند لحظه روی همون نت بمون.',
  'No voice was heard that stayed on one note. Sing a little louder, and stay on the note for a moment.',
];

/** What is said of a note that was not it. */
function aboutOther(off: number): Both {
  const [fa, en] = apartBy(100 * off);
  const [side, sideEn]: Both = off > 0 ? ['بالاتر', 'above'] : ['پایین‌تر', 'below'];
  return [
    `هنوز نه: ${fa} ${side} از نت اصلی موندی. یه بار دیگه گوش کن. نتی رو پیدا کن که بعدش دیگه منتظر چیزی نباشی.`,
    `Not yet: you stayed ${en} ${sideEn} the home note. Listen once more, and find the note after which you wait for nothing.`,
  ];
}

export function FinishIt(props: {
  of: Daramad;
  /** What is heard, and from where on it is missing. */
  span: Span;
  end: number;
}) {
  const { of, span, end } = props;
  const spoken = useSpoken();
  const { take } = useTake(of);
  const voice = useSounding();
  const [phase, setPhase] = useState<'rest' | 'asking' | 'singing'>('rest');
  /** How far off the last note was, in semitones; that nobody was heard; or nothing yet. */
  const [sung, setSung] = useState<number | 'nobody' | null>(null);
  const since = useRef(0);
  const home = take?.known.home;
  const hearing = useHearing((heard, now) => {
    if (phase !== 'singing' || home === undefined) return;
    const note = settledOn(heard.points);
    if (note === null && now - since.current < PATIENCE) return;
    const off = note === null ? 'nobody' : besideHome(note, home);
    setPhase('rest');
    setSung(off);
    if (off !== 'nobody') feedbackSound(Math.abs(off) <= NEAR);
  });
  const begin = async () => {
    setSung(null);
    if (micState.value !== 'on') {
      setPhase('asking');
      if (!(await startMic())) return setPhase('rest');
    }
    setPhase('rest');
    voice.play('cut', of, [span[0], end], {
      then: () => {
        hearing.clear();
        since.current = performance.now();
        setPhase('singing');
      },
    });
  };
  const mic = micState.value;
  const isRefused = mic === 'denied' || mic === 'unavailable' || mic === 'error';
  const isRight = typeof sung === 'number' && Math.abs(sung) <= NEAR;
  const isBusy = phase !== 'rest' || voice.on !== null;
  return (
    <div class="finish-it" data-testid="finish-it" data-phase={phase} data-off={String(sung ?? '')}>
      <div class="row">
        {isBusy ? (
          <>
            {voice.isHalted && (
              <SignButton
                class="primary"
                onClick={voice.goOn}
                sign="play"
                says={spoken(GO_ON)}
                data-testid="finish-go-on"
              />
            )}
            <SignButton
              key="stop"
              onClick={() => {
                voice.stop();
                setPhase('rest');
              }}
              sign="stop"
              says={spoken(STOP)}
              data-testid="finish-stop"
            />
          </>
        ) : (
          <Listen
            of={voice}
            isMain={!isRight}
            says={sung === null ? ['گوش کن و تمومش کن', 'Listen, and finish it'] : AGAIN}
            hear={() => void begin()}
          />
        )}
        {!isBusy && (
          <button
            type="button"
            class={isRight ? 'primary' : 'quiet'}
            onClick={() => voice.play('whole', of, span)}
            data-testid="finish-shown"
          >
            <Named of={['ببین خواننده چطور تمومش می‌کنه', 'Hear how the singer ends it']} />
          </button>
        )}
      </div>
      <div role="status">
        {phase === 'singing' && <Lines of={LISTENS} />}
        {phase === 'rest' && sung !== null && (
          <Lines of={sung === 'nobody' ? NOBODY : isRight ? RIGHT : aboutOther(sung)} />
        )}
      </div>
      {isRefused && (
        <div class="note-box bad left">
          <Lines of={micTrouble(mic)} />
        </div>
      )}
      <Missing of={voice} />
      <Fetched all={[of]} />
    </div>
  );
}
