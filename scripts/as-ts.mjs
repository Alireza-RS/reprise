// Lets a script that Node runs by itself load the app's own code. The app's
// files name each other without the ending ".ts": Vite knows what is meant,
// Node has to be told.

import { registerHooks } from 'node:module';
import { basename } from 'node:path';

/** Whether a file of the app is named, by a file of the app, without its ending. */
const isBare = (name, by) =>
  name.startsWith('.') && !basename(name).includes('.') && !by?.includes('/node_modules/');

registerHooks({
  resolve: (name, context, next) =>
    next(isBare(name, context.parentURL) ? `${name}.ts` : name, context),
});
