// Guitar: the tuner, the first chords, changes against the clock, strumming,
// and the notes of the first frets. Everything is heard through the
// microphone (engine/guitar).

import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { ChangeDrill } from './Change';
import { ChordDrill } from './Chord';
import { FindOnGuitar } from './Find';
import { GuitarScreen } from './Screen';
import { StrumDrill } from './Strum';
import { TuneDrill } from './Tune';

registerDrill('guitar-tune', TuneDrill);
registerDrill('guitar-find', FindOnGuitar);
registerDrill('guitar-chord', ChordDrill);
registerDrill('guitar-change', ChangeDrill);
registerDrill('guitar-strum', StrumDrill);
registerScreen('guitar', 'Guitar', GuitarScreen);
