// A solo voice, phrase by phrase: Persian avaz above all, and any other voice
// that sings alone in a recording of the learner's own.

import { solos } from '../../app/state';
import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { AvazScreen, SoloDrill } from './screens';

registerDrill('solo-answer', SoloDrill);
registerScreen(
  'avaz',
  ([id, place]) =>
    place
      ? `Phrase ${place}`
      : ((id && solos.value.find((one) => one.id === id)?.solo.title) ?? 'Persian singing'),
  AvazScreen,
);
