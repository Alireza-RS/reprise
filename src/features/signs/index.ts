// The signs around the notes: their practice, and the page that lists them.

import { registerDrill } from '../../drills/registry';
import { registerScreen } from '../../screens/registry';
import { PageWay, ReadSign } from './drills';
import { SignsScreen } from './SignsScreen';

registerDrill('read-sign', ReadSign);
registerDrill('page-way', PageWay);
registerScreen('signs', SignsScreen);
