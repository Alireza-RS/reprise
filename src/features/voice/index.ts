// Voice: the learner's range, small exercises, songs sung in time in a key that
// fits, and recordings to compare.

import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { HoldNote, JoinNotes, SingJump, SingNote, SlideUp } from './exercises';
import { LineScreen, SingLine } from './LineScreen';
import { SingPart } from './SingPart';
import { StartOnBeat } from './StartOnBeat';
import { VoiceScreen } from './VoiceScreen';

registerDrill('sing-note', SingNote);
registerDrill('voice-steady', HoldNote);
registerDrill('voice-slide', SlideUp);
registerDrill('voice-legato', JoinNotes);
registerDrill('voice-interval', SingJump);
registerDrill('voice-onset', StartOnBeat);
registerDrill('sing-chunk', SingPart);
registerDrill('sing-line', SingLine);
registerScreen('voice', 'Voice', VoiceScreen);
registerScreen('line', 'Line by line', LineScreen);
