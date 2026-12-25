// Lets a script that Node runs by itself load the app's own code. The app's
// files name each other without the ending ".ts": Vite knows what is meant,
// Node has to be told.

import { registerHooks } from 'node:module';
import { basename } from 'node:path';

registerHooks({
  resolve: (name, context, next) =>
    next(name.startsWith('.') && !basename(name).includes('.') ? `${name}.ts` : name, context),
});
