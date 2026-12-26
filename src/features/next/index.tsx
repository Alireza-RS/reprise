// Which songs to hear next: new ones, and old favourites.

import { registerScreen } from '../../screens/registry';
import { NextScreen } from './NextScreen';

registerScreen('recommend', () => 'What to hear next', NextScreen);
