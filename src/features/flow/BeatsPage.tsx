// The five beats, to be heard and taken apart. What makes a beat feel the way
// it does is hard to say and easy to hear: take one thing out of it, or iron it
// flat, and what is missing is what that thing was good for.

import { useState } from 'preact/hooks';
import { useAwake } from '../../app/hooks';
import { href } from '../../app/router';
import type { BeatSaid } from '../../audio/beats';
import {
  countedAt,
  grooveOf,
  isGroove,
  type Changes,
  type GrooveId,
} from '../../engine/flow/grooves';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';
import { BeatPicture, BeatStyles, chooseBeat, chosenBeat, toggled } from './Beat';
import { useBeatSound } from './beatsound';
import { NoBeat } from './fetched';

/** `first` is the one that was asked for by the address, or else it is the one that was chosen last. */
export function BeatsPage({ first }: { first: string | undefined }) {
  const { id: last, without } = chosenBeat();
  const [id, setId] = useState<GrooveId>(isGroove(first) ? first : last);
  const groove = grooveOf(id);
  const [bpm, setBpm] = useState(groove.bpm);
  const [flat, setFlat] = useState<Pick<Changes, 'straight' | 'even'>>({});
  const sound = useBeatSound();
  const isOn = sound.at !== null;
  useAwake(isOn);
  const changes = { without, ...flat };
  const change = (more: Partial<BeatSaid>) => void sound.change({ id, bpm, ...changes, ...more });
  const pick = (next: GrooveId) => {
    const its = grooveOf(next).bpm;
    setId(next);
    setBpm(its);
    chooseBeat({ id: next });
    change({ id: next, bpm: its });
  };
  const flatten = (more: typeof flat) => {
    const next = { ...flat, ...more };
    setFlat(next);
    change(next);
  };
  const isCountedTwice = countedAt(groove, bpm).of === 2;
  return (
    <main class="page" data-testid="beats" data-on={isOn ? 'yes' : 'no'} data-beat={id}>
      <PageTop title="Rap beats" label="Rap flow" tone="slate" above="flow" brief />
      <BeatStyles id={id} onPick={pick} />
      <section class="card beat-card">
        <BeatPicture
          id={id}
          changes={changes}
          at={sound.at}
          onLane={(lane) => {
            const next = toggled(without, lane);
            chooseBeat({ without: next });
            change({ without: next });
          }}
        />
        <div class="row left">
          {isOn ? (
            <button
              type="button"
              class="primary big flow-stop"
              onClick={sound.stop}
              data-testid="beat-stop"
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              class="primary big"
              onClick={() => void sound.play({ id, bpm, ...changes })}
              data-testid="beat-play"
            >
              Hear it
            </button>
          )}
          <label class="flow-tempo">
            <span>
              <strong class="flow-bpm">{bpm}</strong> beats a minute
              {isCountedTwice ? ', the snare on three' : ''}
            </span>
            <RangeInput
              min={60}
              max={150}
              step={1}
              value={bpm}
              aria-label="Beats a minute"
              aria-valuetext={`${bpm} beats a minute`}
              onInput={(e) => setBpm(Number((e.target as HTMLInputElement).value))}
              onChange={(e) => change({ bpm: Number((e.target as HTMLInputElement).value) })}
              data-testid="beat-tempo"
            />
          </label>
        </div>
        <NoBeat />
        <p class="small muted">
          Press the name of a line to leave it out, and again to bring it back. The higher a mark,
          the louder the stroke. Where it stands to the right of its step, it comes late.
        </p>
      </section>

      <section>
        <h2>What makes it {groove.called.toLowerCase()}</h2>
        <p data-testid="beat-told">{groove.told}</p>
        <p class="small muted">
          After{' '}
          {groove.from.map(({ called, url }, i) => (
            <>
              {i > 0 && ' and '}
              <a href={url} target="_blank" rel="noopener noreferrer">
                {called}
              </a>
            </>
          ))}
          . The bass line and the chords were written for this app.
        </p>
      </section>

      <section>
        <h2>Iron it flat</h2>
        <p>
          The same strokes on the same steps can be a beat or a sewing machine. Take away what a
          hand puts in, one thing at a time, and listen to what goes with it.
        </p>
        <div class="flow-options">
          <label>
            <input
              type="checkbox"
              checked={flat.straight === true}
              onChange={(e) => flatten({ straight: (e.target as HTMLInputElement).checked })}
              data-testid="beat-straight"
            />{' '}
            Nothing comes late
          </label>
          <label>
            <input
              type="checkbox"
              checked={flat.even === true}
              onChange={(e) => flatten({ even: (e.target as HTMLInputElement).checked })}
              data-testid="beat-even"
            />{' '}
            Every stroke equally loud
          </label>
        </div>
        <p class="small muted">
          How loud and how late the strokes are was measured in 34 hip-hop performances by drummers,
          in{' '}
          <a
            href="https://magenta.tensorflow.org/datasets/groove"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google’s Groove MIDI Dataset
          </a>
          . Between two loud strokes on the hi-hat they play one with less than half the force.
        </p>
      </section>

      <a
        class="button"
        href={href('flow/drums')}
        onClick={() => chooseBeat({ id })}
        data-testid="beats-to-drums"
      >
        Rap over it, and tap your syllables
      </a>
    </main>
  );
}
