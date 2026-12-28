// The small demonstrations inside the lessons. Each one makes its idea
// something to hear or move. Lessons name them; this is the list.

import type { ComponentType } from 'preact';
import type { Both } from '../../app/farsi';
import { Lines } from '../farsi';
import { AVAZ_DEMOS } from './avaz';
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
import {
  AtANote,
  LetGo,
  OneBow,
  PageJumps,
  PageLoop,
  Pickup,
  RestOfBar,
  SharedBeat,
  StoppedClock,
  WrittenOut,
} from './signs';
import { DealAgain, SoFar, TwentyLooks } from './taste';
import { Throat } from './throat';
import { Brightness, ClickTrain, Formants, Partials, PitchSlider, Recipes, Wave } from './tone';
import { FiveWeeks } from './weeks';

const DEMOS: Record<string, ComponentType> = {
  ...AVAZ_DEMOS,
  'add-hertz': AddHertz,
  'add-or-multiply': AddOrMultiply,
  'at-a-note': AtANote,
  'beat-gap': BeatGap,
  beating: Beating,
  belief: Belief,
  throat: Throat,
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
  'five-weeks': FiveWeeks,
  flux: Flux,
  forgetting: Forgetting,
  formants: Formants,
  'free-line': FreeLine,
  gallop: Gallop,
  grid16: Grid16,
  groups: Groups,
  'hidden-test': HiddenTest,
  interval: IntervalDemo,
  'key-bars': KeyBars,
  keys: Keys,
  'let-go': LetGo,
  meter: Meter,
  metronome: Metronome,
  numbers: Numbers,
  'one-bow': OneBow,
  'one-wave': OneWave,
  'open-strings': OpenStrings,
  overlap: () => <Overlap />,
  'overlap-chords': OverlapChords,
  'overlap-fifth': () => <Overlap start="fifth" />,
  'page-jumps': PageJumps,
  'page-loop': PageLoop,
  partials: Partials,
  pickup: Pickup,
  'pitch-slider': PitchSlider,
  'pulse-fit': PulseFit,
  recipes: Recipes,
  resolve: Resolve,
  'rest-of-bar': RestOfBar,
  'said-again': SaidAgain,
  'long-notes': LongNotes,
  scale: Scale,
  'shared-beat': SharedBeat,
  'so-far': SoFar,
  squeeze: Squeeze,
  staff: Staff,
  'stopped-clock': StoppedClock,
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
  'written-out': WrittenOut,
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
