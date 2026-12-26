// The first page of the lab: two ways to take a flow down, and the flows that
// have been. And which page an address leads to.

import { plural } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { EXAMPLE, EXAMPLE_ID } from '../../content/flows';
import { shapeOf, slotsIn, type Bars, type Flow } from '../../engine/flow/flow';
import { grooveOf, GROOVES, STEPS, type GrooveId, type Row } from '../../engine/flow/grooves';
import { bpmOfLoop } from '../../engine/flow/loops';
import { PageTop } from '../../ui/PageTop';
import { BeatsPage } from './BeatsPage';
import { FLOWS } from './keep';
import { saidSpeed, useLoops } from './loops';
import { nameOf, SheetPage } from './SheetPage';
import { TakeDown } from './TakeDown';
import { TapBackPage } from './TapBack';

export function FlowScreen({ args }: { args: string[] }) {
  const [kind, id, what, bar] = args;
  if (kind === 'record' || kind === 'drums')
    return <TakeDown key={kind} withDrums={kind === 'drums'} />;
  if (kind === 'over') return <TakeDown key={`over ${id ?? ''}`} withDrums recorded={id ?? ''} />;
  if (kind === 'beats') return <BeatsPage key={id} first={id} />;
  if (kind === 'on' && id)
    return what === 'tap' ? (
      <TapBackPage key={id} id={id} bar={Number(bar) || 1} />
    ) : (
      <SheetPage key={id} id={id} />
    );
  return <Flows />;
}

/** The first bars of a flow as a small picture: where there is a syllable and where there is none. */
function Mini({ flow }: { flow: Bars }) {
  const wide = slotsIn(flow.cut);
  const on = new Set(flow.syllables.map((one) => one.slot));
  return (
    <span class={`flow-mini cut-${flow.cut}`} aria-hidden="true">
      {Array.from({ length: Math.min(2, flow.bars) * wide }, (_, slot) => (
        <i class={`${on.has(slot) ? 'on' : ''}${slot % flow.cut === 0 ? ' on-beat' : ''}`} />
      ))}
    </span>
  );
}

/** A long flow as a skyline: for each bar how many syllables it has. */
function Skyline({ flow }: { flow: Bars }) {
  const wide = slotsIn(flow.cut);
  const { perBar } = shapeOf(flow);
  return (
    <svg
      class="flow-skyline"
      viewBox={`0 0 ${flow.bars} ${wide}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d={perBar.map((count, bar) => `M${bar + 0.1} ${wide}v-${count}h0.8v${count}z`).join('')}
      />
    </svg>
  );
}

/** The first bar of a beat as a small picture: hi-hats above, then the snare or the clap, and the kick below. */
function BeatMini({ id }: { id: GrooveId }) {
  const { rows } = grooveOf(id);
  const lines = (['Hi-hat', 'Snare', 'Clap', 'Kick'] as const)
    .map((called) => rows.find((row) => row.called === called))
    .filter((row): row is Row => row !== undefined);
  return (
    <span class="beat-mini" aria-hidden="true">
      {lines.flatMap((row) =>
        [...row.bars[0]!.slice(0, STEPS)].map((letter) => (
          <i class={letter === '.' ? '' : letter === 'X' ? 'on loud' : 'on'} />
        )),
      )}
    </span>
  );
}

function BeatTile({ id }: { id: GrooveId }) {
  const { called, bpm } = grooveOf(id);
  return (
    <a class="tile" href={href(`flow/beats/${id}`)} data-testid={`beat-tile-${id}`}>
      <strong>{called}</strong>
      <BeatMini id={id} />
      <span class="small muted">{bpm} beats a minute</span>
    </a>
  );
}

function FlowTile({ id, flow }: { id: string; flow: Flow }) {
  return (
    <a class="tile" href={href(`flow/on/${id}`)} data-testid={`flow-${id}`}>
      <strong>{nameOf(flow)}</strong>
      {flow.artist && <span class="small muted">{flow.artist}</span>}
      {flow.bars > 8 ? <Skyline flow={flow} /> : <Mini flow={flow} />}
      <span class="small muted">
        {plural(flow.bars, 'bar')} at {Math.round(flow.bpm)},{' '}
        {plural(flow.syllables.length, 'syllable')}
      </span>
    </a>
  );
}

function Flows() {
  const docs = useDocs<Flow>(FLOWS);
  const loops = useLoops();
  const mine = (docs ?? [])
    .filter((doc) => doc.id !== EXAMPLE_ID)
    .sort((a, b) => b.data.made - a.data.made);
  const example = docs?.find((doc) => doc.id === EXAMPLE_ID)?.data ?? EXAMPLE;
  return (
    <main class="page flow-home" data-testid="flow">
      <PageTop title="Rap flow" label="Listen" tone="slate" />
      <section class="card flow-first">
        <h2>Write down a flow</h2>
        <p>
          A rapped line has a tune as well, only it is made of time: which of the sixteen places in
          a bar the syllables fall on, and which they leave empty. Tap them, and you see it.
        </p>
        <div class="row left">
          <a class="button primary" href={href('flow/record')} data-testid="to-record">
            Along with a record
          </a>
          <a class="button" href={href('flow/over')} data-testid="to-drums">
            Your own words, over a beat
          </a>
        </div>

        <p class="small muted">
          The record may play on anything: the app does not need to hear it. You give it the beat by
          tapping. It works for a drum part just as well. Then tap the snare, or the bass drum,
          instead of the voice.
        </p>
        <p class="small">
          <a href={href('why/flow')} data-testid="to-flow-lesson">
            Why sixteen places, and what a flow does with them
          </a>
        </p>
      </section>
      <section>
        <h2>Beats to rap over</h2>
        <div class="tiles beat-tiles">
          {loops.all.map((loop) => (
            <a
              class="tile"
              href={href(`flow/over/${loop.id}`)}
              data-testid={`loop-tile-${loop.id}`}
            >
              <strong>{loop.title}</strong>
              <span class="small muted">
                {loop.about && `${loop.about} `}
                {saidSpeed(bpmOfLoop(loop))} beats a minute.
              </span>
            </a>
          ))}
        </div>
        <p class="small">
          <a href={href('beats')} data-testid="to-shelf">
            Hear them, and add a beat of your own
          </a>
        </p>
      </section>
      <section>
        <h2>Five drum patterns to rap over, and to take apart</h2>
        <div class="tiles beat-tiles">
          {GROOVES.map((id) => (
            <BeatTile id={id} />
          ))}
        </div>
      </section>
      {mine.length > 0 && (
        <section>
          <h2>Your flows</h2>
          <div class="tiles" data-testid="own-flows">
            {mine.map((doc) => (
              <FlowTile key={doc.id} id={doc.id} flow={doc.data} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2>One to look at</h2>
        <div class="tiles">
          <FlowTile id={EXAMPLE_ID} flow={example} />
        </div>
      </section>
    </main>
  );
}
