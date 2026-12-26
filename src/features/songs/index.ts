// Songs of the learner's own: writing them in from paper, taking them from a
// file or a library, and putting their notes right.

import { registerScreen } from '../../screens/registry';
import { AddScreen } from './Add';
import { BeatScreen } from './BeatPage';
import { DrumsScreen } from './DrumGrid';
import { DraftScreen, EditScreen, WriteScreen } from './screens';
import { TracksScreen } from './TracksPage';

registerScreen('add', 'Add a song', AddScreen);
registerScreen('write', 'Write a tune', WriteScreen);
registerScreen('draft', 'Write a tune', DraftScreen);
registerScreen('edit', 'Change the notes', EditScreen);
registerScreen('drums', 'Its drums', DrumsScreen);
registerScreen('beat', 'Beat', BeatScreen);
registerScreen('tracks', 'Song', TracksScreen);
