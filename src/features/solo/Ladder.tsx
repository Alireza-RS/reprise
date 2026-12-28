// The notes of one singer beside the keys of a piano whose key is the home
// note. Everything in it can be touched, and sounds: the keys as a piano, and
// the notes in the singer's own voice, cut out of the recording. Where there
// is no recording a cello plays them. It has no keys, so it can stop its string
// wherever a voice can go.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signed, type Both } from '../../app/farsi';
import { audio, audioReady, playNote, playSamples } from '../../audio/engine';
import { fetchInstrument, hasInstrument } from '../../audio/instruments';
import { fetchPiano, hasPiano } from '../../audio/piano';
import { besidePiano, centsFrom, type Rung } from '../../engine/solo/heights';
import { useStage } from '../../ui/demos/kit';
import { Lines, Named, useFarsi, useSpoken } from '../../ui/farsi';
import { rem } from '../../ui/rem';
import { aboutKey, BETWEEN, onPiano, shortOf, stayedFor } from './words';

/** A half step is so high, in rem, and this much is left over at both ends. */
const STEP = 1.45;
const SPARE = 0.9;
/** How long a key or the cello sounds, and the pause before what comes after it, in seconds. */
const LONG = 1.3;
const PAUSE = 0.15;
/** What plays the notes of a singer who was not recorded. */
const PLAYER = 'cello';
/** How loud all of them are: a voice is as loud on the whole as a struck key, and never cut off at its top. */
const STROKE = 0.3;
const VOICE = 0.17;
const TOP = 0.85;
/** The voice was cut out of a phrase: so it fades at its end, in seconds. */
const FADE = 0.08;

const COMING: Both = ['صداش داره دانلود می‌شه…', 'Downloading its sound…'];

export function Ladder(props: {
  rungs: readonly Rung[];
  home: number;
  /** How far everything is moved, in cents. */
  moved: number;
  /** What there is to know before anything is touched. */
  says: Both;
  /** From which key to which the piano reaches, in cents from the home note. As far as the notes do, where nothing is said. */
  reach?: readonly [low: number, high: number];
  /** Which of the rungs stand out. */
  marked?: (rung: Rung) => boolean;
  /** A rung in the voice of its singer. Null, or left out, where that cannot be heard. */
  sing?: (rung: Rung) => Promise<AudioBuffer | null>;
  /** Takes a rung for the home note. Without it the ladder is only looked at, and nothing is said of how long each is sung. */
  onHome?: (midi: number) => void;
}) {
  const { rungs, home, moved, sing, onHome, marked } = props;
  const isFarsi = useFarsi();
  const spoken = useSpoken();
  const [chosen, setChosen] = useState<number | null>(null);
  const [isComing, setComing] = useState(false);
  const stage = useStage();
  /** Counts what was touched: what is still on its way when something else is touched is not wanted any more. */
  const touched = useRef(0);
  useEffect(() => () => void (touched.current += 1), []);
  const all = rungs.map(({ midi }) => centsFrom(home, midi));
  const [low, high] = props.reach ?? [Math.min(0, ...all), Math.max(0, ...all)];
  const keys: number[] = [];
  for (let key = 100 * Math.floor(low / 100); key <= 100 * Math.ceil(high / 100); key += 100)
    keys.push(key);
  const [bottom, top] = [keys[0]!, keys.at(-1)!];
  const place = (cents: number) => rem(SPARE + ((top - cents) / 100) * STEP - STEP / 2);
  const most = Math.max(...rungs.map(({ share }) => share));

  /** What a rung sounds with, once that is there: the singer, or else the cello. */
  const voiceOf = async (rung: Rung): Promise<AudioBuffer | null> => {
    const voice = (await sing?.(rung).catch(() => null)) ?? null;
    if (!voice && !hasInstrument(PLAYER)) {
      setComing(true);
      await fetchInstrument(PLAYER).catch(() => undefined);
    }
    return voice;
  };
  const piano = async (): Promise<null> => {
    if (!hasPiano()) {
      setComing(true);
      await fetchPiano().catch(() => undefined);
    }
    return null;
  };
  /** Sounds a rung, or a key of the piano by its cents above the home note, one after the other. */
  const hear = async (...what: readonly (Rung | number)[]) => {
    const turn = (touched.current += 1);
    await audioReady();
    const voices = await Promise.all(
      what.map((one) => (typeof one === 'number' ? piano() : voiceOf(one))),
    );
    if (turn !== touched.current) return;
    setComing(false);
    const target = stage.open();
    let when = audio().currentTime + 0.05;
    for (const [i, one] of what.entries()) {
      const voice = voices[i];
      if (voice) when = singAt(voice, when, target);
      else {
        const midi = typeof one === 'number' ? home + one / 100 : one.midi;
        playNote(midi + moved / 100, {
          ...{ when, dur: LONG, gain: STROKE, target },
          ...(typeof one === 'number' ? { voice: 'keys' } : { voice: 'hum', as: PLAYER }),
        });
        when += LONG;
      }
      when += PAUSE;
    }
  };
  // The home note is the first to be told of.
  const at = chosen ?? all.findIndex((cents) => cents === 0);
  const rung = rungs[at];
  return (
    <>
      <Lines of={props.says} />
      <div class="ladder-box" data-testid="ladder">
        <div class="ladder" style={{ height: rem(2 * SPARE + ((top - bottom) / 100) * STEP) }}>
          <span class="ladder-head">{isFarsi ? 'پیانو' : 'Piano'}</span>
          <span class="ladder-head is-singer">{isFarsi ? 'خواننده' : 'Singer'}</span>
          {keys.map((one) => (
            <button
              type="button"
              class="ladder-key"
              style={{ top: place(one) }}
              aria-label={spoken(aboutKey(one))}
              onClick={() => void hear(one)}
              data-testid="ladder-key"
              data-cents={one}
            >
              <span>{isFarsi ? signed(one / 100) : one === 0 ? '0' : shortOf(one, false)}</span>
            </button>
          ))}
          {rungs.map((one, i) => {
            const cents = all[i]!;
            const isBetween = Math.abs(besidePiano(cents).off) >= BETWEEN;
            return (
              <button
                type="button"
                class={`ladder-rung${isBetween ? ' between' : ''}${cents === 0 ? ' home' : ''}${marked?.(one) ? ' new' : ''}`}
                aria-pressed={at === i}
                style={{
                  top: place(cents),
                  '--share': String(Math.round((100 * one.share) / most)),
                }}
                onClick={() => {
                  setChosen(i);
                  void hear(one);
                }}
                data-testid="rung"
                data-cents={cents}
              >
                <span>{shortOf(cents, isFarsi)}</span>
              </button>
            );
          })}
        </div>
        {rung && (
          <div class="ladder-says" data-testid="rung-says">
            <Lines of={onPiano(home, rung.midi)} />
            {onHome && <Lines of={stayedFor(rung.share)} />}
            <div class="row">
              <button
                type="button"
                onClick={() => void hear(rung, besidePiano(all[at]!).key)}
                data-testid="beside-key"
              >
                <Named
                  of={[
                    'اول این نت، بعد نزدیک‌ترین کلید پیانو',
                    'This note, then the nearest piano key',
                  ]}
                />
              </button>
              {onHome && all[at] !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onHome(rung.midi);
                    setChosen(null);
                  }}
                  data-testid="make-home"
                >
                  <Named of={['نت اصلی اینه', 'This is the home note']} />
                </button>
              )}
            </div>
            {isComing && <Lines of={COMING} />}
          </div>
        )}
      </div>
    </>
  );
}

/** Sounds a cut from a recording as loud as a struck key, and says when it is over. */
function singAt(voice: AudioBuffer, when: number, target: AudioNode): number {
  const samples = voice.getChannelData(0);
  let [peak, all] = [1e-4, 0];
  for (const x of samples) {
    peak = Math.max(peak, Math.abs(x));
    all += x * x;
  }
  const gain = Math.min(TOP / peak, VOICE / Math.sqrt(all / samples.length));
  const level = audio().createGain();
  level.connect(target);
  const end = when + voice.duration;
  level.gain.setValueAtTime(1, end - FADE);
  level.gain.linearRampToValueAtTime(0, end);
  playSamples(samples, voice.sampleRate, { when, gain, target: level });
  return end;
}
