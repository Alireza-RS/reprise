// What the app heard of a record, beside what the learner heard. It is shown
// after the verdict and not before: a number would lean on the ear.

import { href } from '../../app/router';
import { STRAIGHT, SURELY_KEY, SWUNG, type Sound } from '../../engine/listen/sound';
import { tempoRelation } from '../../engine/listen/tempo';
import { keyLabel, keyRelation } from '../../engine/listen/tonic';
import type { Heard, Listening } from '../../engine/listen/verdicts';
import { Fold } from '../../ui/Fold';

/** A beat less plain than this is as good as none: made-up songs without a drum came out around it. */
const HARDLY_A_BEAT = 0.15;

const tempoWords = ({ tempo }: Sound) =>
  tempo && tempo.plain >= HARDLY_A_BEAT
    ? `${Math.round(tempo.bpm)} beats a minute`
    : 'no plain beat';
const betweenWords = ({ between }: Sound) =>
  between === null
    ? 'hard to tell'
    : between >= SWUNG
      ? 'swung'
      : between <= STRAIGHT
        ? 'straight'
        : 'in between';
const keyWords = ({ key }: Sound) =>
  key
    ? `${key.ahead >= SURELY_KEY ? '' : 'perhaps '}${keyLabel(key.pc, key.mode)}`
    : 'no notes to go by';

interface Line {
  id: string;
  name: string;
  say: (sound: Sound) => string;
  why?: string;
}

const LINES: readonly Line[] = [
  { id: 'tempo', name: 'Tempo', say: tempoWords, why: 'beat' },
  { id: 'between', name: 'Between the beats', say: betweenWords, why: 'swing' },
  {
    id: 'starts',
    name: 'Notes and hits that begin',
    say: ({ starts }) => `${starts.toFixed(1)} a second`,
    why: 'onset',
  },
  {
    id: 'brightness',
    name: 'Balance point of the sound',
    say: ({ brightness }) => `${Math.round(brightness / 10) * 10} Hz`,
    why: 'brightness',
  },
  {
    id: 'range',
    name: 'From soft to loud',
    say: ({ range }) => `${Math.round(range)} decibels`,
  },
  { id: 'key', name: 'Key', say: keyWords, why: 'key-estimate' },
];

/** The learner's own tempo and key, where the app has something to set beside them. */
function BesideYours({ sound, yours }: { sound: Sound; yours: Listening }) {
  const { tempo, key } = sound;
  const taps = yours.tempo;
  const mode = yours.mode === 'unsure' ? null : yours.mode;
  const said: { id: string; is: string; text: string }[] = [];
  if (taps && tempo && tempo.plain >= HARDLY_A_BEAT) {
    const is = tempoRelation(taps.bpm, tempo.bpm);
    const [mine, its] = [Math.round(taps.bpm), Math.round(tempo.bpm)];
    said.push({
      id: 'tempo',
      is,
      text: {
        same: `You tapped ${mine} and the app counted ${its}: the same beat.`,
        double: `You tapped ${mine} and the app counted ${its}: the same pulse, counted twice as fast. Neither is wrong.`,
        half: `You tapped ${mine} and the app counted ${its}: the same pulse, counted half as fast. Neither is wrong.`,
        different: `You tapped ${mine} and the app counted ${its}. If your taps were even, trust them: people find a beat more surely than this app does.`,
      }[is],
    });
  }
  if (yours.tonic && mode && key) {
    const own = { pc: yours.tonic.pc, mode };
    const is = keyRelation(own, key);
    const [mine, its] = [keyLabel(own.pc, own.mode), keyLabel(key.pc, key.mode)];
    said.push({
      id: 'key',
      is,
      text: {
        same: `Your ear and the app agree on the key: ${mine}.`,
        relative: `You heard ${mine} and the app ${its}. The two have the same seven notes and differ only in which of them is home, and that is what an ear hears better than a count.`,
        parallel: `You and the app agree on the home note and differ on the colour: ${mine} against ${its}. The third note of the scale decides it.`,
        different: `You heard ${mine} and the app ${its}. The app counts which notes there are most of; whether the music comes to rest on one of them is for an ear to say.`,
      }[is],
    });
  }
  return (
    <>
      {said.map(({ id, is, text }) => (
        <p data-testid={`beside-${id}`} data-relation={is}>
          {text}
        </p>
      ))}
    </>
  );
}

/** The app's numbers for one song: its first fifteen seconds beside all of it. */
export function HeardCard(props: { heard: Heard; yours?: Listening; title?: string }) {
  const { heard, yours } = props;
  const sides = [
    { name: 'First 15 seconds', sound: heard.opening },
    { name: 'The whole song', sound: heard.whole },
  ].filter((side): side is { name: string; sound: Sound } => side.sound !== null);
  const best = heard.whole ?? heard.opening;
  if (!best) return null;
  return (
    <section class="card" data-testid="heard-card" data-by={heard.by}>
      <h2>{props.title ?? 'What the app heard'}</h2>
      <table class="numbers">
        <thead>
          <tr>
            <th scope="col" />
            {sides.map(({ name }) => (
              <th scope="col">{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LINES.map(({ id, name, say, why }) => (
            <tr data-testid={`heard-${id}`}>
              <th scope="row">{why ? <a href={href(`why/${why}`)}>{name}</a> : name}</th>
              {sides.map(({ sound }) => (
                <td>{say(sound)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {yours && <BesideYours sound={best} yours={yours} />}
      <Fold name="how-it-knows">
        <summary>How it knows, and how far to believe it</summary>
        <p class="small">
          The app cuts the sound into slices, a hundred to the second. A note or a hit begins where
          many frequencies grow at once. The time after which such beginnings come round again is
          the beat, and how many there are in a second is how busy the music is. The balance point
          is the frequency with as much of the sound above it as below: the higher it lies, the
          brighter the record sounds. The key is the one whose seven notes it heard the most of.
        </p>
        <p class="small">
          On made-up records of which everything was known, it had the key right in eight of ten,
          and nearly always missed by one step. It had the tempo right in eight of ten too, and
          otherwise it was nearly always out by exactly double or half. Where it says “perhaps”, it
          was right about half the time.{' '}
          {heard.by === 'mic'
            ? 'A room and a microphone colour every sound, so the balance point means little by itself. It is good for setting records beside each other that were heard in the same place.'
            : 'Measured straight from the file, so nothing of a room is in it. The app never sets such numbers beside those that came through a microphone.'}
        </p>
      </Fold>
    </section>
  );
}
