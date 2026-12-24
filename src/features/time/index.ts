// Time: the metronome, rhythm tapping, songs played in time, left-hand
// chords, and the measurements that make timing marks fair.

import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { ChordsChunk, PlayThrough, PlayTime } from './PlayTime';
import { TapRhythm } from './TapRhythm';
import { TimeScreen } from './TimeScreen';

registerDrill('tap-rhythm', TapRhythm);
registerDrill('play-time', PlayTime);
registerDrill('chords-chunk', ChordsChunk);
registerDrill('play-through', PlayThrough);
registerScreen('time', 'Time', TimeScreen);
