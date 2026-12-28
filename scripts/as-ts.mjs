// Lets a script that Node runs by itself load the app's own code. The app's
// files name each other without the ending ".ts", and a folder by its name
// alone: Vite knows what is meant, Node has to be told.

import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { basename } from 'node:path';

/** Whether a file of the app is named, by a file of the app, without its ending. */
const isBare = (name, by) =>
  name.startsWith('.') && !basename(name).includes('.') && !by?.includes('/node_modules/');

const inFull = (name, by) =>
  existsSync(new URL(`${name}.ts`, by)) ? `${name}.ts` : `${name}/index.ts`;

registerHooks({
  resolve: (name, context, next) =>
    next(isBare(name, context.parentURL) ? inFull(name, context.parentURL) : name, context),
});
