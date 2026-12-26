// The shelf of beats: the ones that were written for this app, and sound files
// of the learner's own. And the page of one of their own, where its count is
// looked at, listened to and put right.

import { useEffect, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { go, href } from '../../app/router';
import {
  halfAsFast,
  IN_A_BAR,
  oneAt,
  SURELY,
  twiceAsFast,
  type Found,
  type Heard,
} from '../../engine/flow/findbeat';
import { plainTerms, siteName } from '../../engine/flow/freebeats';
import {
  bpmOfLoop,
  idOfOwn,
  keptAs,
  loopOfOwn,
  LOOPS,
  type Loop,
  type OwnBeat,
} from '../../engine/flow/loops';
import { PageTop } from '../../ui/PageTop';
import { useBeatSound, type BeatPlaying } from '../flow/beatsound';
import { NoBeat } from '../flow/fetched';
import { saidSpeed, useOwnBeats } from '../flow/loops';
import { Pads, type PadTap } from '../flow/Pads';
import { BeatLights } from '../time/parts';
import { storedOffsets } from '../time/run';
import { FindBeats } from './Find';
import {
  addBeat,
  CARRIED,
  changeBeat,
  countFromTaps,
  listenAgain,
  NotTaken,
  recount,
  removeBeat,
} from './own';

export function BeatsScreen({ args }: { args: string[] }) {
  const [id] = args;
  return id ? <OwnPage key={id} id={id} /> : <Shelf />;
}

/** How long something is, as it stands on a record sleeve. */
const lengthOf = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Plays one beat at a time, at its own speed. */
function useOneAtATime() {
  const sound = useBeatSound();
  const [on, setOn] = useState<string | null>(null);
  const stop = () => {
    sound.stop();
    setOn(null);
  };
  const play = async (loop: Loop, fromBar?: number) => {
    setOn(loop.id);
    await sound.play({ id: loop.id, bpm: bpmOfLoop(loop) }, fromBar);
    // Where its sound could not be had, nothing plays, and the page has said why.
    if (sound.where(performance.now()) === null) setOn((now) => (now === loop.id ? null : now));
  };
  return { sound, on, stop, play };
}

function Row(props: {
  loop: Loop;
  isOn: boolean;
  sound: BeatPlaying;
  onHear: () => void;
  /** How long it is, where it is not a loop of a few bars. */
  long?: string;
}) {
  const { loop, isOn, sound, onHear, long } = props;
  return (
    <div class="beat-row" data-testid={`shelf-${loop.id}`} data-on={isOn ? 'yes' : 'no'}>
      <div class="beat-row-says">
        <strong>{loop.title}</strong>
        <span class="small muted">
          {loop.about && `${loop.about} `}
          {saidSpeed(bpmOfLoop(loop))} beats a minute{long ? `, ${long} long` : ''}.
          {loop.unsure && ' The app found no steady beat in it.'}
        </span>
      </div>
      <div class="row left">
        <button type="button" onClick={onHear} data-testid={`hear-${loop.id}`}>
          {isOn ? 'Stop' : 'Hear it'}
        </button>
        <a class="button" href={href(`flow/over/${loop.id}`)} data-testid={`rap-${loop.id}`}>
          Rap over it
        </a>
        {loop.own && (
          <a class="button quiet" href={href(`beats/${keptAs(loop.id)}`)}>
            Its count
          </a>
        )}
      </div>
      {isOn && (
        <BeatLights beatsPerBar={IN_A_BAR} beat={sound.beat} countIn={Infinity} phase="count" />
      )}
    </div>
  );
}

function Shelf() {
  const own = useOwnBeats();
  const { sound, on, stop, play } = useOneAtATime();
  const [isBusy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** Counts what begins to sound here, so that a beat that is heard from another site falls silent. */
  const [quiet, setQuiet] = useState(0);
  const hear = (loop: Loop) => {
    if (on === loop.id) return stop();
    setQuiet((count) => count + 1);
    void play(loop);
  };
  const add = async (file: File) => {
    stop();
    setSaid(null);
    setBusy(true);
    try {
      go(`beats/${await addBeat(file)}`);
    } catch (error) {
      setSaid(error instanceof NotTaken ? error.message : 'This file could not be kept.');
      setBusy(false);
    }
  };
  return (
    <main class="page" data-testid="beat-shelf">
      <PageTop title="Beats" label="Rap flow" tone="slate" above="flow" />
      <section class="card">
        <h2>Written for this app</h2>
        <p class="small muted">
          Four pieces of eight bars, played by recorded instruments. Each goes round for as long as
          you like.
        </p>
        {LOOPS.map((loop) => (
          <Row
            key={loop.id}
            loop={loop}
            isOn={on === loop.id}
            sound={sound}
            onHear={() => hear(loop)}
          />
        ))}
        <NoBeat />
      </section>
      <section class="card">
        <h2>Your own</h2>
        {(own ?? []).map(({ id, beat }) => {
          const loop = loopOfOwn(id, beat);
          return (
            <Row
              key={id}
              loop={loop}
              isOn={on === loop.id}
              sound={sound}
              onHear={() => hear(loop)}
              long={lengthOf(beat.seconds)}
            />
          );
        })}
        <p>
          An instrumental, or a loop, that you have as a sound file. The app listens for how fast it
          goes and where its bars begin, and you can put both right.
        </p>
        <div class="row left">
          <button
            type="button"
            class="primary"
            disabled={isBusy}
            onClick={() => picker.current?.click()}
            data-testid="add-beat"
          >
            {isBusy ? 'Listening to it' : 'Add a sound file'}
          </button>
        </div>
        <input
          ref={picker}
          type="file"
          accept="audio/*"
          hidden
          data-testid="beat-file"
          onChange={(event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            input.value = '';
            if (file) void add(file);
          }}
        />
        {said && (
          <p class="note-box bad" role="alert" data-testid="beat-said">
            {said}
          </p>
        )}
        <p class="small muted">
          The file is kept with your record, as it is. Nothing is sent anywhere. Listening to a
          whole song takes a few seconds.
        </p>
      </section>
      <FindBeats quiet={quiet} onSound={stop} />
      <section>
        <h2>Only drums</h2>
        <p class="small">
          Five drum patterns that keep their sound at any speed.{' '}
          <a href={href('flow/drums')}>Rap over one</a>, or{' '}
          <a href={href('flow/beats')}>take one apart</a>.
        </p>
      </section>
    </main>
  );
}

function OwnPage({ id }: { id: string }) {
  const own = useOwnBeats();
  const beat = own?.find((one) => one.id === id)?.beat;
  // Once it has been removed the page goes back to the shelf, and until then it shows the last that was known of it.
  const last = useRef(beat);
  if (beat) last.current = beat;
  if (own === null && !last.current) return <main class="page" data-testid="beat-page" />;
  if (!last.current)
    return (
      <main class="page" data-testid="beat-page">
        <PageTop title="Beats" label="Rap flow" tone="slate" above="beats" />
        <p>
          This beat is not in your record. <a href={href('beats')}>All beats</a>
        </p>
      </main>
    );
  return <Own id={id} beat={last.current} />;
}

/** The whole recording as a picture: how loud it is from its beginning to its end, and which part of it goes round. */
function Whole(props: {
  beat: OwnBeat;
  loop: Loop;
  /** Where it is now, in seconds from the beginning of the file. */
  at: number | null;
  onPick: (bar: number) => void;
}) {
  const { beat, loop, at, onPick } = props;
  const shape = beat.shape ?? [];
  const bar = loop.long / loop.bars;
  const x = (seconds: number) => (seconds / beat.seconds) * shape.length;
  // A line for every bar where there is room for them, else for every fourth or sixteenth.
  const every = [1, 4, 16, 64].find((n) => (loop.bars / n) * 3 <= shape.length) ?? 64;
  return (
    <svg
      class="beat-whole"
      viewBox={`0 0 ${Math.max(1, shape.length)} 100`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`The whole recording, ${lengthOf(beat.seconds)} long. Press a place to hear it from there.`}
      data-testid="beat-whole"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const seconds = ((event.clientX - box.left) / box.width) * beat.seconds;
        onPick(Math.min(loop.bars - 1, Math.max(0, Math.floor((seconds - loop.from) / bar))));
      }}
    >
      <rect class="beat-round" x={x(loop.from)} y="0" width={x(loop.long)} height="100" />
      {shape.map((loud, i) => (
        <rect x={i + 0.1} y={(100 - loud) / 2} width="0.8" height={Math.max(1, loud)} />
      ))}
      {Array.from({ length: Math.floor(loop.bars / every) + 1 }, (_, i) =>
        // A tick above and one below, so that a bar line does not hide the stroke that stands on it.
        [0, 88].map((y) => (
          <line
            class="beat-bar-line"
            x1={x(loop.from + i * every * bar)}
            x2={x(loop.from + i * every * bar)}
            y1={y}
            y2={y + 12}
          />
        )),
      )}
      {at !== null && <line class="now" x1={x(at)} x2={x(at)} y1="0" y2="100" />}
    </svg>
  );
}

const LINES: readonly { of: keyof Heard; called: string }[] = [
  { of: 'snare', called: 'Sharp strokes' },
  { of: 'low', called: 'Low sounds' },
  { of: 'all', called: 'Everything' },
];

/** One bar as the app heard it: what begins on each of its sixteen places, added up over all the bars. */
function HeardBar({ heard, at }: { heard: Heard; at: number | null }) {
  return (
    <div class="beat-picture beat-heard" data-testid="beat-heard">
      <div class="beat-line beat-count" aria-hidden="true">
        <span />
        <div>
          {[1, 2, 3, 4].map((beat) => (
            <span>{beat}</span>
          ))}
        </div>
      </div>
      {LINES.map(({ of, called }) => (
        <div class="beat-line" data-line={of} data-steps={heard[of].join('')}>
          <span class="beat-lane">{called}</span>
          <svg viewBox="0 0 160 30" preserveAspectRatio="none" role="img" aria-label={called}>
            {heard[of].map((much, step) => (
              <rect
                class={step === at ? 'now' : undefined}
                x={step * 10 + 1.6}
                y={30 - much * 3.2}
                width="5.6"
                height={much * 3.2}
              />
            ))}
          </svg>
        </div>
      ))}
    </div>
  );
}

function Own({ id, beat }: { id: string; beat: OwnBeat }) {
  const loop = loopOfOwn(id, beat);
  const { sound, on, stop, play } = useOneAtATime();
  const isOn = on === loop.id;
  const [title, setTitle] = useState(beat.title);
  const [taps, setTaps] = useState<readonly number[]>([]);
  const [isBusy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [isLeaving, setLeaving] = useState(false);
  useEffect(() => stop, []);

  const found: Found = { bpm: beat.bpm, first: beat.first, sure: beat.sure };
  const bar = loop.long / loop.bars;
  /** Does something that takes a moment where the file has to be listened to again, and plays on. */
  const work = async (doing: () => Promise<void>, onFail: string) => {
    const wasOn = isOn;
    stop();
    setSaid(null);
    setTaps([]);
    setBusy(true);
    try {
      await doing();
    } catch {
      setSaid(onFail);
    }
    setBusy(false);
    return wasOn;
  };
  const again = async (next: Found) => {
    const wasOn = await work(
      () => recount(id, beat, next),
      'The sound file of this beat could not be read, so its count stays as it is.',
    );
    if (wasOn) void play(loopOfOwn(id, { ...beat, bpm: next.bpm, first: next.first }));
  };
  const tap = ({ t, source }: PadTap) => {
    const where = sound.where(t);
    if (where === null) return;
    // Where this device's delay has been measured it is taken off: a tap arrives later than the finger moved.
    const late = (storedOffsets()[source] ?? 0) / 1000;
    setTaps((all) => [...all, loop.from + where - late]);
  };
  const useTaps = async () => {
    const mine = taps;
    let next: Found | null = null;
    const wasOn = await work(async () => {
      next = await countFromTaps(id, beat, mine);
      if (next) await recount(id, beat, next);
    }, 'The sound file of this beat could not be read, so its count stays as it is.');
    const got = next as Found | null;
    if (!got)
      setSaid(
        'Those taps did not make a beat. Tap along evenly, at least four times, and begin on a one.',
      );
    else if (wasOn) void play(loopOfOwn(id, { ...beat, bpm: got.bpm, first: got.first }));
  };

  const sixteenth = isOn ? sound.sixteenth : null;
  const at = sixteenth === null ? null : loop.from + (sixteenth * bar) / 16;
  return (
    <main
      class="page"
      data-testid="beat-page"
      data-bpm={beat.bpm.toFixed(3)}
      data-first={beat.first.toFixed(3)}
    >
      <PageTop title={beat.title} label="Beats" tone="slate" above="beats" />
      <section class="card">
        <p data-testid="beat-count">
          <strong class="flow-bpm">{saidSpeed(beat.bpm)}</strong> beats a minute.{' '}
          {plural(loop.bars, 'bar')} go round, from{' '}
          {beat.first < 0.01 ? 'its beginning' : `${beat.first.toFixed(2)} seconds in`}.{' '}
          {beat.byHand
            ? 'You have put this count right yourself.'
            : beat.sure < SURELY
              ? 'The app found no steady beat in this recording, so this count is a guess. You can still rap over it. To have bars that fit, tap its beat below.'
              : 'The app heard this by listening. The lights and the picture say whether it is right.'}
        </p>
        <BeatLights
          beatsPerBar={IN_A_BAR}
          beat={isOn ? sound.beat : null}
          countIn={Infinity}
          phase="count"
        />
        <p class="small muted" role="status" data-testid="beat-bar">
          {isOn && sound.beat !== null
            ? `Bar ${Math.floor(sound.beat / IN_A_BAR) + 1} of ${loop.bars}`
            : `${lengthOf(beat.seconds)} long`}
        </p>
        <Whole beat={beat} loop={loop} at={at} onPick={(from) => void play(loop, from)} />
        <div class="row">
          <button
            type="button"
            class={`primary big${isOn ? ' flow-stop' : ''}`}
            disabled={isBusy}
            onClick={() => (isOn ? stop() : void play(loop))}
            data-testid="beat-hear"
          >
            {isOn ? 'Stop' : 'Hear it'}
          </button>
          <a class="button" href={href(`flow/over/${idOfOwn(id)}`)} data-testid="beat-rap">
            Rap over it
          </a>
        </div>
        <NoBeat />
      </section>

      <section class="card">
        <h2>Is the count right?</h2>
        <p>
          While it plays, the first light should come on where you would say “one”. In most rap the
          bass drum stands there, and the sharp stroke of a snare or a clap on two and on four. This
          is one bar as the app heard it, all bars laid over each other:
        </p>
        {beat.heard && (
          <HeardBar heard={beat.heard} at={sixteenth === null ? null : sixteenth % 16} />
        )}
        <div class="row left">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void again(oneAt(found, found.first + 60 / found.bpm))}
            data-testid="one-later"
          >
            The one is a beat later
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void again(oneAt(halfAsFast(found), found.first))}
            data-testid="half-as-fast"
          >
            Half as fast
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void again(oneAt(twiceAsFast(found), found.first))}
            data-testid="twice-as-fast"
          >
            Twice as fast
          </button>
          <button
            type="button"
            class="quiet"
            disabled={isBusy}
            onClick={() =>
              void work(
                () => listenAgain(id, beat),
                'The sound file of this beat could not be read, so its count stays as it is.',
              )
            }
            data-testid="listen-again"
          >
            Let the app listen again
          </button>
        </div>
        <h3>Or tap it yourself</h3>
        <p class="small">
          Let it play, and tap along on the beat, evenly, beginning on a one. Four taps are enough,
          and more make it surer. The app then looks for the beat near your taps.
        </p>
        {isOn ? (
          <>
            <Pads has={['beat']} onTap={tap} />
            <p class="small beat-taps" role="status" data-testid="beat-taps">
              {plural(taps.length, 'tap')} so far{taps.length < 4 ? '. Four make a beat.' : '.'}
            </p>
            <div class="row left">
              <button
                type="button"
                class="primary"
                disabled={taps.length < 4 || isBusy}
                onClick={() => void useTaps()}
                data-testid="use-taps"
              >
                Use these taps
              </button>
              {taps.length > 0 && (
                <button type="button" class="quiet" onClick={() => setTaps([])}>
                  Start the taps again
                </button>
              )}
            </div>
          </>
        ) : (
          <p class="small muted">The pad for tapping is here while it plays.</p>
        )}
        {isBusy && (
          <p class="small" role="status">
            Listening to it.
          </p>
        )}
        {said && (
          <p class="note-box bad" role="alert" data-testid="beat-said">
            {said}
          </p>
        )}
      </section>

      <section class="card">
        <h2>Its name, and the file</h2>
        <label class="beat-name">
          <span>What it is called</span>
          <input
            type="text"
            value={title}
            maxLength={80}
            onInput={(event) => setTitle(event.currentTarget.value)}
            onChange={() => void changeBeat(id, beat, { title: title.trim() || beat.title })}
            data-testid="beat-title"
          />
        </label>
        {beat.source && (
          <p class="small" data-testid="beat-source">
            {beat.source.by ? `By ${beat.source.by}, found on ` : 'Found on '}
            {siteName(beat.source.from)} with Openverse. {plainTerms(beat.source.terms)}
            {beat.source.page && (
              <>
                {' '}
                <a href={beat.source.page} target="_blank" rel="noopener noreferrer">
                  Its page
                </a>
              </>
            )}
            {beat.source.termsAt && (
              <>
                {beat.source.page ? ', ' : ' '}
                <a href={beat.source.termsAt} target="_blank" rel="noopener noreferrer">
                  {beat.source.page ? 'its terms' : 'Its terms'}
                </a>
              </>
            )}
            {(beat.source.page || beat.source.termsAt) && '.'}
          </p>
        )}
        <p class="small muted">
          The sound file has {(beat.bytes / 1_000_000).toFixed(1)} MB and is kept with your record,
          unchanged.
          {beat.bytes > CARRIED &&
            ' That is more than 5 MB: some ways of carrying a record from one device to another leave such large files behind, and Obsidian’s own Sync does so on its standard plan. On the other device this beat would then be listed without its sound.'}
        </p>
        {isLeaving ? (
          <div class="row left">
            <button
              type="button"
              class="danger"
              onClick={() => {
                stop();
                void removeBeat(id, beat).then(() => go('beats'));
              }}
              data-testid="beat-remove-yes"
            >
              Remove it, sound file and all
            </button>
            <button type="button" onClick={() => setLeaving(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button
            type="button"
            class="quiet"
            onClick={() => setLeaving(true)}
            data-testid="beat-remove"
          >
            Remove this beat
          </button>
        )}
        {isLeaving && (
          <p class="small muted">
            Flows that you rapped over it stay. They play over drums from then on.
          </p>
        )}
      </section>
    </main>
  );
}
