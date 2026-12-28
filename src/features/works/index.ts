// How a piece works. Several tunes at once, heard on the three violins of the
// birdsong in Vivaldi's "Spring": the way through it step by step, and a game
// that asks which of the three comes in, drops out or is missing. What comes
// back, heard on the whole movement: its plan, and a button to press when the
// tune returns. And musical sentences, heard on the "Ode to Joy".

import type { ComponentType } from 'preact';
import { h } from 'preact';
import { nameOf } from '../../content/places';
import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { BirdsScreen } from './Birds';
import { ReturnsScreen } from './Returns';
import { SentencesScreen } from './Sentences';
import { WhichLine } from './WhichLine';
import { WorksScreen } from './Works';

const PAGES: Record<string, { title: string; screen: ComponentType }> = {
  birds: { title: 'The three birds', screen: BirdsScreen },
  returns: { title: 'What comes back', screen: ReturnsScreen },
  sentences: { title: 'Musical sentences', screen: SentencesScreen },
};

const Screen: ComponentType<{ args: string[] }> = ({ args: [page] }) =>
  h(PAGES[page ?? '']?.screen ?? WorksScreen, {});

registerDrill('ear-lines', WhichLine);
registerScreen('works', Screen, ([page]) => PAGES[page ?? '']?.title ?? nameOf('works'));
