// Runs the unit tests once in each of several places on earth, side by side.
//
// When a review comes back is counted in the learner's own days, so it depends
// on the clock where the learner is. A fault there shows only on a computer in
// the right place: one was found by a computer in London and by no other.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Clocks that change in spring and autumn, north and south; and one that is half an hour off and never changes. */
const ZONES = ['Europe/London', 'America/New_York', 'Pacific/Auckland', 'Asia/Tehran'];

const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url));

/** A test may take three times as long as usual here, in ms: four runs share one computer. */
const PATIENCE = 60_000;

const runs = ZONES.map(
  (zone) =>
    new Promise((resolve) => {
      let said = '';
      const run = spawn(
        process.execPath,
        [vitest, 'run', '--reporter=dot', `--testTimeout=${PATIENCE}`],
        { env: { ...process.env, TZ: zone } },
      );
      run.stdout.on('data', (part) => (said += part));
      run.stderr.on('data', (part) => (said += part));
      run.on('close', (code) => {
        const tests = /Tests\s+(.*)/.exec(said)?.[1] ?? 'did not run';
        console.log(`${zone}: ${tests.trim()}`);
        if (code !== 0) console.log(said);
        resolve(code === 0);
      });
    }),
);

process.exitCode = (await Promise.all(runs)).every(Boolean) ? 0 : 1;
