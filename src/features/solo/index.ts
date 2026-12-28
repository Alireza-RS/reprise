// آواز سنتی, traditional avaz, phrase by phrase: from any recording in which a
// voice sings alone.

import { digits, type Both } from '../../app/farsi';
import { solos } from '../../app/state';
import { nameOf } from '../../content/places';
import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { titleOf } from './daramad';
import { WHERE, WHERE_IS_IT } from './Place';
import { AvazScreen, SoloDrill } from './screens';
import { NAME } from './words';

function placeAt([id, place]: readonly string[]): Both {
  if (place === WHERE) return WHERE_IS_IT;
  if (place) return [`جمله ${digits(place)}`, `Phrase ${place}`];
  const solo = solos.value.find((one) => one.id === id)?.solo;
  return solo ? titleOf(solo) : [NAME[0], nameOf('avaz')];
}

registerDrill('solo-answer', SoloDrill);
registerScreen(
  'avaz',
  AvazScreen,
  (args) => placeAt(args)[1],
  (args) => placeAt(args)[0],
);
