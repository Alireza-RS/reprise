import type { SettingKey } from '../../src/app/prefs';

// Every setting has to be shown to do what its row says. Most can be shown
// without a page, by asking the part of the app that works by them; the rest
// only in a browser. The two lists are typed so that a setting added without
// a check in one of them does not compile.

/** Checked in tests/settings.test.ts. */
export type WithoutPage =
  | 'minutes'
  | 'newNotes'
  | 'newPassages'
  | 'newOthers'
  | 'newRounds'
  | 'warmUps'
  | 'secondLooks'
  | 'lessonSeconds'
  | 'recall'
  | 'longestWait'
  | 'dayStarts'
  | 'quickSeconds'
  | 'slips'
  | 'hitWindow'
  | 'evenWithin'
  | 'countInBars'
  | 'firstTempo'
  | 'tempoSteps'
  | 'easeOff'
  | 'singWithin'
  | 'a4';

/** Checked in e2e/settings.spec.ts. */
export type OnThePage = Exclude<SettingKey, WithoutPage>;
