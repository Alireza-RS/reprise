// The rap flow lab: the rhythm of a verse, tapped along with a record or over
// the app's own drums, written down on sixteen slots a bar, looked at, heard
// and tapped back.

import { registerScreen } from '../../screens/registry';
import { FlowScreen } from './FlowScreen';

registerScreen(
  'flow',
  ([kind, , what]) => {
    if (kind === 'on') return what === 'tap' ? 'Tap it back' : 'Flow';
    return kind === undefined ? 'Rap flow' : 'Tapping';
  },
  FlowScreen,
);
