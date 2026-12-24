// The session the app would start now.

import { hasDrill } from '../drills/registry';
import { currentSong, planSession, type SessionPlan } from '../engine/session/planner';
import type { SkillDef } from '../engine/skills/types';
import { shapeFrom, type Prefs } from './prefs';
import { canRun, catalog, learner, now, prefs } from './state';

/** Whether sessions on this device may use a drill: it exists, its inputs are there, and its kind of practice is not switched off. */
export function sessionCan(def: SkillDef, by: Prefs = prefs.value): boolean {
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
