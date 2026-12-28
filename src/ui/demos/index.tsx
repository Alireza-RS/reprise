// The small demonstrations inside the lessons. Each one makes its idea
// something to hear or move. Lessons name them; this is the list.

import type { ComponentType } from 'preact';
import type { Both } from '../../app/farsi';
import { Lines } from '../farsi';
import { Belief } from './belief';
import {
  AddHertz,
  Chords,
  Keys,
  Numbers,
  Resolve,
  Scale,
  Staff,
  Transpose,
  Triads,
  TwoHomes,
} from './harmony';
import { SuddenPart, TwoPlaces } from './following';
import { Together, TwoHands } from './hands';
import { SaidAgain } from './again';
import { EarlyPart, Gallop, OneWave, TwoLines } from './lines';
import { BreathRoom, FreeLine } from './line';
import { LongNotes } from './longer';
import { Ladder, OneNote } from './loud';
import { Flux, Forgetting, HiddenTest, KeyBars, Squeeze } from './machine';
import {
  AddOrMultiply,
  Beating,
  Cents,
  Chain,
  Divide,
  Fifths,
  IntervalDemo,
  OpenStrings,
  Overlap,
  OverlapChords,
  StringDemo,
} from './relations';
import {
  BeatGap,
  Delay,
  Grid16,
  Groups,
  Meter,
  Metronome,
  PulseFit,
  Strum,
  Swing,
  Tie,
  Values,
} from './rhythm';
import { BreathPush, EarLoop, VowelBeat } from './singing';
import { BesideKeys, FlipsDemo, Heaps } from './solo';
import { DealAgain, SoFar, TwentyLooks } from './taste';
import { Brightness, ClickTrain, Formants, Partials, PitchSlider, Recipes, Wave } from './tone';

const DEMOS: Record<string, ComponentType> = {
  'add-hertz': AddHertz,
  'add-or-multiply': AddOrMultiply,
  'beat-gap': BeatGap,
  beating: Beating,
  belief: Belief,
  'beside-keys': BesideKeys,
  'breath-push': BreathPush,
  'breath-room': BreathRoom,
  brightness: Brightness,
  cents: Cents,
  chain: Chain,
  chords: Chords,
  ladder: Ladder,
  'one-note': OneNote,
  'click-train': ClickTrain,
  'deal-again': DealAgain,
  delay: Delay,
  divide: Divide,
  'ear-loop': EarLoop,
  'early-part': EarlyPart,
  fifths: Fifths,
  flips: FlipsDemo,
  flux: Flux,
  forgetting: Forgetting,
  formants: Formants,
  'free-line': FreeLine,
  gallop: Gallop,
  grid16: Grid16,
  groups: Groups,
  heaps: Heaps,
  'hidden-test': HiddenTest,
  interval: IntervalDemo,
  'key-bars': KeyBars,
  keys: Keys,
  meter: Meter,
  metronome: Metronome,
  numbers: Numbers,
  'one-wave': OneWave,
  'open-strings': OpenStrings,
  overlap: () => <Overlap />,
  'overlap-chords': OverlapChords,
  'overlap-fifth': () => <Overlap start="fifth" />,
  partials: Partials,
  'pitch-slider': PitchSlider,
  'pulse-fit': PulseFit,
  recipes: Recipes,
  resolve: Resolve,
  'said-again': SaidAgain,
  'long-notes': LongNotes,
  scale: Scale,
  'so-far': SoFar,
  squeeze: Squeeze,
  staff: Staff,
  string: StringDemo,
  strum: Strum,
  swing: Swing,
  tie: Tie,
  together: Together,
  transpose: Transpose,
  triads: Triads,
  'twenty-looks': TwentyLooks,
  'two-hands': TwoHands,
  'two-homes': TwoHomes,
  'two-lines': TwoLines,
  'two-places': TwoPlaces,
  'sudden-part': SuddenPart,
  values: Values,
  'vowel-beat': VowelBeat,
  wave: Wave,
};

export const DEMO_NAMES = Object.keys(DEMOS);

export function Demo(props: { name: string; hint?: Both | string }) {
  const Component = DEMOS[props.name];
  if (!Component) return null;
  return (
    <div class="demo" data-testid="demo" data-demo={props.name}>
      {props.hint && (
        <div class="demo-hint">
          <Lines of={props.hint} />
        </div>
      )}
      <Component />
    </div>
  );
}
