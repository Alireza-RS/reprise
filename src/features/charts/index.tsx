// Hits with their chords: which of them can be played already, and a page for
// each one, with its picture, a band that plays it, and a light that runs along
// with the record. And the same for chord sheets that the learner has found.

import { registerScreen } from '../../screens/registry';
import { ChartScreen } from './ChartScreen';
import { HitsScreen } from './HitsScreen';
import { SheetScreen } from './SheetScreen';

registerScreen('hits', 'Play a hit', HitsScreen);
registerScreen('chart', 'Its chords', ChartScreen);
registerScreen('sheet', 'Chords you found', SheetScreen);
