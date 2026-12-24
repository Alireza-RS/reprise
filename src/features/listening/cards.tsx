// The parts of the page on which one song is judged: tempo, what the ear
// catches, the resting note, and what a streaming app says. Each gets the
// listening as it stands and a way to change it.

import { useState } from 'preact/hooks';
import { clockText, plural } from '../../app/format';
import { HOST } from '../../app/host';
import { href } from '../../app/router';
import { playChord } from '../../audio/engine';
import { holdNotes, micState, onMicFrame, startMic } from '../../audio/mic';
import type { PitchFrame } from '../../engine/input/pitchtracker';
import { paceWord, tempoRelation, type TapReading } from '../../engine/listen/tempo';
import { homeName, keyLabel, keyRelation, parseKey, steadyPitch } from '../../engine/listen/tonic';
import { INSTRUMENTS, type Listening } from '../../engine/listen/verdicts';
import { Keyboard } from '../../ui/Keyboard';
import { rem } from '../../ui/rem';

export const SURENESS = ['a coin toss', 'leaning', 'fairly sure', 'sure', 'certain'] as const;

export interface CardProps {
  l: Listening;
  patch: (change: Partial<Listening>) => void;
  /** Seconds since the song began. */
  seconds: () => number;
}

/** The question that comes after fifteen seconds. */
export function GutCard({ l, patch, seconds }: CardProps) {
  return (
    <section class="card" data-testid="gut-prompt" role="alert" style={{ marginBottom: 0 }}>
      <h2>Fifteen seconds. Your gut verdict?</h2>
      <div class="row">
        <button
          type="button"
          class={l.gut === 'like' ? 'primary' : ''}
          onClick={() => patch({ gut: 'like', gutAtSeconds: l.gutAtSeconds ?? seconds() })}
          data-testid="gut-like"
        >
          Like
        </button>
        <button
          type="button"
          class={l.gut === 'not' ? 'primary' : ''}
          onClick={() => patch({ gut: 'not', gutAtSeconds: l.gutAtSeconds ?? seconds() })}
          data-testid="gut-not"
        >
          Not for me
        </button>
      </div>
      {l.gut !== null && (
        <>
          <p>How sure are you?</p>
          <div class="row">
            {SURENESS.map((word, i) => (
              <button
                type="button"
                onClick={() => patch({ sureness: i + 1 })}
                data-testid={`sure-${i + 1}`}
              >
                {i + 1}
                <span class="small muted"> {word}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** Tapping the beat. The taps themselves are kept by the page, since the space bar taps as well. */
export function TempoCard(props: {
  tempo: TapReading | null;
  taps: number;
  onTap: (event: PointerEvent) => void;
  onAgain: () => void;
}) {
  const { tempo, taps: tapCount } = props;
  return (
    <section class="card" data-testid="tempo-card">
      <div class="row spread">
        <h2>Tempo</h2>
        <a class="small" href={href('why/beat')}>
          Why?
        </a>
      </div>
      <p class="small muted">
        Tap along with the beat, here or with the space bar. Four taps give a first number; keep
        going and it settles.
      </p>
      <div class="center">
        <button
          type="button"
          class="tap-pad"
          data-testid="tap-pad"
          onPointerDown={(e) => {
            e.preventDefault();
            props.onTap(e);
          }}
        >
          Tap
        </button>
      </div>
      <p data-testid="tap-count" data-taps={tapCount}>
        {tempo ? (
          <>
            <strong data-testid="tempo-bpm" data-bpm={tempo.bpm.toFixed(1)}>
              {Math.round(tempo.bpm)} beats a minute
            </strong>
            : {paceWord(tempo.bpm)}. One beat lasts {(tempo.gapMs / 1000).toFixed(2)} seconds.
          </>
        ) : tapCount === 0 ? (
          'No taps yet.'
        ) : (
          `${plural(tapCount, 'tap')}. Keep going.`
        )}
      </p>
      {tempo && (
        <>
          <p class="small" data-testid="tempo-others">
            It could as fairly be counted as{' '}
            <span data-testid="tempo-half">{Math.round(tempo.bpm / 2)}</span> or{' '}
            <span data-testid="tempo-double">{Math.round(tempo.bpm * 2)}</span>. Nothing in the
            sound marks which pulse is the beat: a tap on every second beat, or two taps to a beat,
            fit the song just as well.
          </p>
          <p class="small muted" data-testid="tempo-steady">
            {tempo.steady
              ? `Your taps were even: within about ${Math.max(1, Math.round(tempo.wobbleMs))} ms of each other.`
              : `Your taps were uneven (about ${Math.round(tempo.wobbleMs)} ms apart from each other), so treat the number as rough. A few more taps will steady it.`}
          </p>
          <button
            type="button"
            class="quiet small"
            data-testid="tempo-reset"
            onClick={() => {
              props.onAgain();
            }}
          >
            Count again
          </button>
        </>
      )}
    </section>
  );
}

export function EarCard({ l, patch, seconds }: CardProps) {
  return (
    <section class="card" data-testid="ear-card">
      <h2>What your ear catches</h2>
      <div class="row">
        {l.voiceAtSeconds === null ? (
          <button
            type="button"
            onClick={() => patch({ voiceAtSeconds: seconds() })}
            data-testid="voice-in"
          >
            The voice comes in now
          </button>
        ) : (
          <span class="pill" data-testid="voice-at">
            The voice came in at {clockText(l.voiceAtSeconds)}
            <button
              type="button"
              class="quiet small"
              onClick={() => patch({ voiceAtSeconds: null })}
            >
              undo
            </button>
          </span>
        )}
      </div>
      <p class="small muted">Which of these can you hear? Tick any; leave the rest.</p>
      <div class="row">
        {INSTRUMENTS.map((name) => {
          const on = l.instruments.includes(name);
          return (
            <button
              type="button"
              class={on ? 'primary' : ''}
              aria-pressed={on}
              data-testid={`inst-${name.replace(/\s+/g, '-')}`}
              onClick={() =>
                patch({
                  instruments: on
                    ? l.instruments.filter((n) => n !== name)
                    : [...l.instruments, name],
                })
              }
            >
              {name}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The key as the learner's own ear finds it, once both halves of it are there. */
const keyByEarOf = (l: Listening) =>
  l.tonic && l.mode && l.mode !== 'unsure' ? { pc: l.tonic.pc, mode: l.mode } : null;

/** The note the song comes to rest on, hummed or found on the keys, and its colour. */
export function RestingNoteCard(props: {
  l: Listening;
  patch: CardProps['patch'];
  /** While the learner hums, nobody should take that for the record. */
  onHum: (isHumming: boolean) => void;
}) {
  const { l, patch } = props;
  const [hum, setHum] = useState<'idle' | 'listening' | 'failed'>('idle');
  const keyByEar = keyByEarOf(l);
  const root = l.tonic ? 48 + l.tonic.pc : 48;
  const listenForHum = async () => {
    setHum('listening');
    if (!(await startMic())) {
      setHum('failed');
      return;
    }
    // Raw pitch readings are wanted here, not notes: a hum must not count as a key press.
    const release = holdNotes();
    props.onHum(true);
    const frames: PitchFrame[] = [];
    let finished = false;
    const finish = (reading: ReturnType<typeof steadyPitch>) => {
      if (finished) return;
      finished = true;
      stop();
      window.clearTimeout(giveUp);
      release();
      props.onHum(false);
      if (reading)
        patch({ tonic: { pc: reading.pc, cents: reading.cents, hz: reading.hz, by: 'hum' } });
      setHum(reading ? 'idle' : 'failed');
    };
    const stop = onMicFrame((frame) => {
      frames.push(frame);
      if (frames.length % 20 !== 0) return;
      // A full second of one steady pitch is taken as the answer.
      const reading = steadyPitch(frames, { minMs: 1000 });
      if (reading) finish(reading);
    });
    // After eight seconds, settle for the best shorter stretch, or say that nothing was heard.
    const giveUp = window.setTimeout(() => finish(steadyPitch(frames)), 8000);
  };
  return (
    <section class="card" data-testid="tonic-card">
      <div class="row spread">
        <h2>The resting note</h2>
        <a class="small" href={href('why/key')}>
          Why?
        </a>
      </div>
      <p class="small muted">
        Most songs come to rest on one note, and most end on it. As the song ends, hum that note.
        Stop the record first, or the microphone will hear the record instead of you.
      </p>
      <div class="row">
        <button
          type="button"
          onClick={() => void listenForHum()}
          disabled={hum === 'listening'}
          data-testid="hum-start"
        >
          {hum === 'listening' ? 'Listening: hum one steady note…' : 'Listen to my hum'}
        </button>
        {micState.value === 'denied' && (
          <span class="pill bad">
            The microphone is not allowed {HOST === 'obsidian' ? 'here' : 'in this browser'}.
          </span>
        )}
      </div>
      {hum === 'failed' && (
        <p class="note-box bad" data-testid="hum-failed">
          No steady note was heard. Hum a little louder and hold it for a full second, or find the
          note on the keys below.
        </p>
      )}
      <p class="small muted">
        Or find it by trying keys. The last key you press is taken as the resting note.
      </p>
      <Keyboard
        low={60}
        high={71}
        labels
        marked={l.tonic ? [60 + l.tonic.pc] : []}
        hints={false}
        computerKeys={false}
      />
      {l.tonic && (
        <p data-testid="tonic" data-pc={l.tonic.pc} data-by={l.tonic.by}>
          Resting note:{' '}
          <strong>{homeName(l.tonic.pc, l.mode === 'minor' ? 'minor' : 'major')}</strong>
          {l.tonic.by === 'hum'
            ? ` (you hummed it ${Math.abs(l.tonic.cents) < 10 ? 'in tune' : `${Math.abs(Math.round(l.tonic.cents))} cents ${l.tonic.cents > 0 ? 'sharp' : 'flat'}`}; the note name is what counts here)`
            : ' (from the key you pressed)'}
          .
        </p>
      )}
      <div class="row spread">
        <p style={{ margin: 0 }}>Does the song sound major (brighter) or minor (darker)?</p>
        <a class="small" href={href('why/mode')}>
          Why?
        </a>
      </div>
      <div class="row">
        {(['major', 'minor', 'unsure'] as const).map((m) => (
          <button
            type="button"
            class={l.mode === m ? 'primary' : ''}
            aria-pressed={l.mode === m}
            onClick={() => patch({ mode: m })}
            data-testid={`mode-${m}`}
          >
            {m === 'unsure' ? 'Not sure' : m === 'major' ? 'Major' : 'Minor'}
          </button>
        ))}
      </div>
      {l.tonic && (
        <div class="row">
          <span class="small muted">Hear the two colours on your resting note:</span>
          <button
            type="button"
            class="quiet small"
            onClick={() => playChord([root, root + 4, root + 7], { dur: 1.4 })}
            data-testid="hear-major"
          >
            major
          </button>
          <button
            type="button"
            class="quiet small"
            onClick={() => playChord([root, root + 3, root + 7], { dur: 1.4 })}
            data-testid="hear-minor"
          >
            minor
          </button>
        </div>
      )}
      {keyByEar && (
        <p data-testid="key-by-ear">
          So the key, by your ear: <strong>{keyLabel(keyByEar.pc, keyByEar.mode)}</strong>.
        </p>
      )}
    </section>
  );
}

export function ServiceCard(props: { l: Listening; patch: CardProps['patch'] }) {
  const { l, patch } = props;
  const { tempo } = l;
  const keyByEar = keyByEarOf(l);
  const serviceKey = l.service?.key ? parseKey(l.service.key) : null;
  return (
    <section class="card" data-testid="service-card">
      <h2>What a streaming app says</h2>
      <p class="small muted">
        If the track is on a service that shows tempo and key, type them in to compare. Both boxes
        can stay empty.
      </p>
      <div class="row">
        <input
          type="number"
          min="20"
          max="400"
          placeholder="BPM"
          aria-label="Beats per minute shown by the service"
          style={{ width: rem(6) }}
          data-testid="service-bpm"
          value={l.service?.bpm ?? ''}
          onInput={(e) => {
            const value = Number((e.target as HTMLInputElement).value);
            patch({ service: { bpm: value > 0 ? value : null, key: l.service?.key ?? '' } });
          }}
        />
        <input
          type="text"
          placeholder="Key, such as A minor"
          aria-label="Key shown by the service"
          data-testid="service-key"
          value={l.service?.key ?? ''}
          onInput={(e) =>
            patch({
              service: {
                bpm: l.service?.bpm ?? null,
                key: (e.target as HTMLInputElement).value,
              },
            })
          }
        />
      </div>
      {tempo && l.service?.bpm ? (
        <p data-testid="service-tempo" data-relation={tempoRelation(tempo.bpm, l.service.bpm)}>
          {
            {
              same: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same beat.`,
              double: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same pulse, counted at twice the speed. Neither is wrong.`,
              half: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}: the same pulse, counted at half the speed. Neither is wrong.`,
              different: `Your taps say ${Math.round(tempo.bpm)} and the service says ${l.service.bpm}. They are not the same beat, nor half or double. Tap a few more bars and see which holds.`,
            }[tempoRelation(tempo.bpm, l.service.bpm)]
          }
        </p>
      ) : null}
      {l.service?.key && !serviceKey && (
        <p class="small muted" data-testid="service-key-unread">
          Write the key as a note and a colour, such as “F sharp minor” or “Bb”.
        </p>
      )}
      {keyByEar && serviceKey && (
        <p data-testid="service-key-relation" data-relation={keyRelation(keyByEar, serviceKey)}>
          {
            {
              same: `Your ear and the service agree: ${keyLabel(serviceKey.pc, serviceKey.mode)}.`,
              relative: `You say ${keyLabel(keyByEar.pc, keyByEar.mode)}, the service says ${keyLabel(serviceKey.pc, serviceKey.mode)}. Those two keys use exactly the same seven notes and differ only in which one is home, so software mixes them up easily. You may both be half right.`,
              parallel: `You and the service agree on the home note and differ on the colour: ${keyLabel(keyByEar.pc, keyByEar.mode)} against ${keyLabel(serviceKey.pc, serviceKey.mode)}. Listen for the third note of the scale.`,
              different: `You say ${keyLabel(keyByEar.pc, keyByEar.mode)}, the service says ${keyLabel(serviceKey.pc, serviceKey.mode)}. Hum the last note again and try the keys either side.`,
            }[keyRelation(keyByEar, serviceKey)]
          }
        </p>
      )}
      <input
        type="text"
        placeholder="A note to yourself"
        aria-label="A note about this song"
        style={{ width: '100%' }}
        data-testid="listen-note"
        value={l.note}
        onInput={(e) => patch({ note: (e.target as HTMLInputElement).value })}
      />
    </section>
  );
}
