// The shelf of beats: the recorded beats that came with the app, and sound
// files of the learner's own.

import { registerScreen } from '../../screens/registry';
import { BeatsScreen } from './Screen';

registerScreen('beats', ['Beats', 'A beat'], BeatsScreen);
