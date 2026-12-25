// A recording into notes: from a file, or live through the microphone.

import { registerScreen } from '../../screens/registry';
import { RecordingScreen } from './RecordingScreen';

registerScreen('recording', 'A recording into notes', RecordingScreen);
