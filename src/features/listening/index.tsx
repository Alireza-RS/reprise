// The Listening lab: play any record or track on another device, tap its
// tempo, find its resting note, and give a verdict fifteen seconds in and
// again at the end.

import { registerScreen } from '../../screens/registry';
import { List } from './List';
import { Side } from './Side';
import { Track } from './Track';

function ListenScreen({ args }: { args: string[] }) {
  const [key, title = '', artist = '', album = ''] = args;
  if (!key) return <List />;
  if (key === 'side') return <Side key={title} id={title} />;
  return <Track key={key} trackKey={key} title={title} artist={artist} album={album} />;
}

registerScreen(
  'listen',
  ([key]) => (!key ? 'Listening lab' : key === 'side' ? 'Side' : 'Song'),
  ListenScreen,
);
