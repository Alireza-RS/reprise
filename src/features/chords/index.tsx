// Chord patterns: what a chord does in its key, and which songs go the same
// way. It works from the learner's own songs and from old ones that are free.
// Hooktheory, which has newer songs, is asked by whoever has an account there.

import { registerScreen } from '../../screens/registry';
import { PatternScreen } from './PatternScreen';
import { WalkScreen } from './WalkScreen';

registerScreen('chords', 'Chord patterns', PatternScreen);
registerScreen('walk', 'Its chords', WalkScreen);
