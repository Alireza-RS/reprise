// The session the app would start now.

import { hasDrill } from '../drills/registry';
import { currentSong, planSession, type SessionPlan } from '../engine/session/planner';
import { isSung, type SkillDef } from '../engine/skills/types';
import { shapeFrom, type Prefs } from './prefs';
import { canRun, catalog, learner, now, prefs, savePrefs } from './state';

/** How long singing stays out of sessions once somebody has said that they cannot sing where they are, in ms. */
const QUIET_FOR = 2 * 60 * 60 * 1000;

/** Leaves singing out of this device's sessions for the next two hours, or brings it back before they are over. */
export async function leaveSingingOut(isOut = true): Promise<void> {
  if (isOut || prefs.value.quietUntil > 0)
    await savePrefs({ quietUntil: isOut ? now().getTime() + QUIET_FOR : 0 });
}

const isQuiet = ({ quietUntil }: Prefs): boolean => {
  const left = quietUntil - now().getTime();
  // Longer than it can be: the clock of the device was put back meanwhile.
  return left > 0 && left <= QUIET_FOR;
};

/** Whether sessions on this device may use a drill: it exists, its inputs are there, and its kind of practice is not switched off. */
export function sessionCan(def: SkillDef, by: Prefs = prefs.value): boolean {
  if (isSung(def) && (by.areasOff.includes('voice') || isQuiet(by))) return false;
  return hasDrill(def.drill) && canRun(def) && !by.areasOff.includes(def.area);
}

/** Plans a session by the settings as they are, or by others that are only being looked at. */
export function nextSession(by: Prefs = prefs.value): SessionPlan {
  const model = learner();
  return planSession({
    learner: model,
    catalog: catalog.value,
    now: now(),
    minutes: by.minutes,
    songId: currentSong(model, catalog.value, by.songId),
    can: (def) => sessionCan(def, by),
    shape: shapeFrom(by),
  });
}
