// Takes the trained numbers of the note finder out of Spotify's package and
// writes them down one after the other, as borrowed/basic-pitch/numbers.f32.
//
//   npm pack @spotify/basic-pitch@1.0.1      (and unpack the archive)
//   node scripts/basic-pitch.ts <the unpacked folder>
//
// The package keeps them for TensorFlow: a table that names every array with
// its shape, and one long file with the arrays behind each other. Besides the
// trained numbers it holds the tables of a filter bank, 170,000 numbers that
// can be worked out from a formula (src/engine/transcribe/picture.ts does so).
// Those stay behind.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (!folder) throw new Error('Say where the unpacked package is');

interface Table {
  weightsManifest: { weights: { name: string; shape: number[]; dtype: string }[] }[];
}
const table = JSON.parse(readFileSync(join(folder, 'model/model.json'), 'utf8')) as Table;
const bytes = readFileSync(join(folder, 'model/group1-shard1of1.bin'));

/** Where each array begins in the long file, and how many numbers it has. */
const arrays = new Map<string, { from: number; count: number; shape: string }>();
let at = 0;
for (const { name, shape, dtype } of table.weightsManifest[0]!.weights) {
  if (dtype !== 'float32' && dtype !== 'int32') throw new Error(`${name} holds ${dtype}`);
  const count = shape.reduce((product, n) => product * n, 1);
  arrays.set(name.replace('StatefulPartitionedCall/model_1/', ''), {
    from: at,
    count,
    shape: shape.join(' by '),
  });
  at += 4 * count;
}
if (at !== bytes.length) throw new Error(`The table speaks of ${at} bytes, not ${bytes.length}`);

/** The arrays that are taken, in the order in which src/engine/transcribe/net.ts reads them. */
const TAKEN: [name: string, shape: string][] = [
  // How bright the picture is made before anything else: one factor, one number added.
  ['batch_normalization/FusedBatchNormV3/Scaled', '1'],
  ['batch_normalization/FusedBatchNormV3/Offset', '1'],
  // Six steps, each with its patches (height by width by layers in by layers out) and what is added after.
  ['conv2d_1/Conv2D_weights', '3 by 39 by 8 by 8'],
  ['conv2d_1/Conv2D_bn_offset', '8'],
  ['contours-reduced/Conv2D/ReadVariableOp', '5 by 5 by 8 by 1'],
  ['contours-reduced/BiasAdd/ReadVariableOp', '1'],
  ['conv2d_2/Conv2D/ReadVariableOp', '7 by 7 by 1 by 32'],
  ['conv2d_2/BiasAdd/ReadVariableOp', '32'],
  ['conv2d_3/Conv2D/ReadVariableOp', '7 by 3 by 32 by 1'],
  ['conv2d_3/BiasAdd/ReadVariableOp', '1'],
  ['conv2d_4/Conv2D_weights', '5 by 5 by 8 by 32'],
  ['conv2d_4/Conv2D_bn_offset', '32'],
  ['conv2d_5/Conv2D/ReadVariableOp', '3 by 3 by 33 by 1'],
  ['conv2d_5/BiasAdd/ReadVariableOp', '1'],
];

const parts = TAKEN.map(([name, shape]) => {
  const found = arrays.get(name);
  if (!found)
    throw new Error(
      `There is no ${name}. There are: ${[...arrays.keys()].filter((k) => k.includes(name.split('/')[0]!)).join(', ')}`,
    );
  if (found.shape !== shape) throw new Error(`${name} is ${found.shape}, not ${shape}`);
  return bytes.subarray(found.from, found.from + 4 * found.count);
});
const numbers = Buffer.concat(parts);
writeFileSync('borrowed/basic-pitch/numbers.f32', numbers);
console.log(`${numbers.length / 4} numbers of ${bytes.length / 4}`);
