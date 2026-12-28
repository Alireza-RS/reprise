// Songs of the learner's own: writing them in from paper, taking them from a
// file or a library, and putting their notes right.

import { solos } from '../../app/state';
import { nameOf } from '../../content/places';
import { registerScreen } from '../../screens/registry';
import { AddScreen } from './Add';
import { BringScreen } from './Bring';
import { BeatScreen } from './BeatPage';
import { DrumsScreen } from './DrumGrid';
import { DraftScreen, EditScreen, WriteScreen } from './screens';
import { TracksScreen } from './TracksPage';

registerScreen('add', AddScreen);
registerScreen('bring', BringScreen, ([how, id, place]) =>
  how !== 'sing'
    ? nameOf('bring')
    : place
      ? `Phrase ${place}`
      : (solos.value.find((one) => one.id === id)?.solo.title ?? nameOf('bring/sing')),
);
registerScreen('write', WriteScreen);
registerScreen('draft', DraftScreen, nameOf('write'));
registerScreen('edit', EditScreen, 'Change the notes');
registerScreen('drums', DrumsScreen, 'Its drums');
registerScreen('beat', BeatScreen, 'Beat');
registerScreen('tracks', TracksScreen, 'Song');
