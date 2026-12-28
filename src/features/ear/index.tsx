// Ear games: a round of short questions about sounds that are made on the
// spot, tapping along, finding the note a tune wants to end on, and the same
// questions about the learner's own records.

import { nameOf } from '../../content/places';
import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { Choose } from './Choose';
import { EarScreen } from './EarScreen';
import { HomeNote } from './HomeNote';
import { TapAlong } from './TapAlong';

registerDrill('ear-choice', Choose);
registerDrill('ear-tempo', TapAlong);
registerDrill('ear-tonic', HomeNote);
registerScreen('ear', EarScreen, ([kind]) => (kind === 'own' ? 'Your records' : nameOf('ear')));
