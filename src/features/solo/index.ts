// آواز سنتی, traditional avaz, phrase by phrase: from any recording in which a
// voice sings alone.

import { digits } from '../../app/farsi';
import { solos } from '../../app/state';
import { nameOf } from '../../content/places';
import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { AvazScreen, SoloDrill } from './screens';
import { NAME } from './words';

const titleOf = (id: string | undefined) => solos.value.find((one) => one.id === id)?.solo.title;

registerDrill('solo-answer', SoloDrill);
registerScreen(
  'avaz',
  AvazScreen,
  ([id, place]) => (place ? `Phrase ${place}` : (titleOf(id) ?? nameOf('avaz'))),
  ([id, place]) => (place ? `جمله ${digits(place)}` : (titleOf(id) ?? NAME[0])),
);
