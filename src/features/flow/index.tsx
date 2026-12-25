// The rap flow lab: the rhythm of a verse, tapped along with a record or over
// one of the app's own beats, written down on sixteen slots a bar, looked at,
// heard and tapped back.

import { registerScreen } from '../../screens/registry';
import { FlowScreen } from './FlowScreen';

registerScreen(
  'flow',
  ([kind, , what]) => {
    if (kind === 'on') return what === 'tap' ? 'Tap it back' : 'Flow';
    if (kind === 'beats') return 'Rap beats';
    return kind === undefined ? 'Rap flow' : 'Tapping';
  },
  FlowScreen,
);
