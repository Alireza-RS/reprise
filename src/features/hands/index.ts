// Both hands at once: rhythms to tap with a finger of each, and songs on two staves.

import { registerDrill } from '../../drills/registry';
import { HandsChunk } from './HandsChunk';
import { HandsTap } from './HandsTap';

registerDrill('hands-tap', HandsTap);
registerDrill('hands-chunk', HandsChunk);
