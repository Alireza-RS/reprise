// The session the app would start now.

import { hasDrill } from '../drills/registry';
import {
  currentSong,
  longOnes,
  nextReview,
  planSession,
  type SessionPlan,
} from '../engine/session/planner';
import { SOLO_SKILL } from '../engine/skills/catalog';
import { isHeard, isStrummed, isSung, type SkillDef } from '../engine/skills/types';
import { LINES_SKILL } from '../engine/works/which';
import { shapeFrom, type Prefs } from './prefs';
import { canRun, catalog, learner, now, prefs, savePrefs, solos } from './state';

/** How long something stays out of sessions once somebody has said that it cannot be done where they are, in ms. */
const OUT_FOR = 2 * 60 * 60 * 1000;

/** What cannot be done everywhere, and where it is kept until when it stays out. */
const UNTIL = {
  singing: 'quietUntil',
  listening: 'soundlessUntil',
  guitar: 'guitarlessUntil',
} as const;

export type Elsewhere = keyof typeof UNTIL;

/** Whether a skill asks for something that cannot be done everywhere, and for what. */
export const elsewhere = (def: SkillDef): Elsewhere | null =>
  isSung(def) ? 'singing' : isHeard(def) ? 'listening' : isStrummed(def) ? 'guitar' : null;

/** Leaves such things out of this device's sessions for the next two hours, or brings them back before they are over. */
export async function leaveOut(what: Elsewhere, isOut = true): Promise<void> {
  if (isOut || prefs.value[UNTIL[what]] > 0)
    await savePrefs({ [UNTIL[what]]: isOut ? now().getTime() + OUT_FOR : 0 });
}

const isOut = (what: Elsewhere, by: Prefs): boolean => {
  const left = by[UNTIL[what]] - now().getTime();
  // Longer than it can be: the clock of the device was put back meanwhile.
  return left > 0 && left <= OUT_FOR;
};

/** What is left out of this device's sessions for now, and until when. */
export const leftOut = (): { what: Elsewhere; until: number }[] =>
  (Object.keys(UNTIL) as Elsewhere[])
    .filter((what) => isOut(what, prefs.value))
    .map((what) => ({ what, until: prefs.value[UNTIL[what]] }));

/** Whether sessions on this device may use a drill: it exists, its inputs are there, and its kind of practice is not switched off. */
export function sessionCan(def: SkillDef, by: Prefs = prefs.value): boolean {
  if (isSung(def) && by.areasOff.includes('voice')) return false;
  if (def.id === SOLO_SKILL && solos.value.length === 0) return false;
  // Three violins of a real piece: first met on its own pages, where they are fetched and shown.
  if (def.id === LINES_SKILL && !learner().introduced(def.id)) return false;
  const place = elsewhere(def);
  if (place && isOut(place, by)) return false;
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

/** What has its time now and is too long for a session: all of a long song in one go. */
export const longOnesHere = (): SkillDef[] =>
  longOnes({ learner: learner(), catalog: catalog.value, now: now(), can: sessionCan });

/** When the next review falls on this device, or null where there is none. */
export const nextReviewHere = (): Date | null =>
  nextReview({ learner: learner(), catalog: catalog.value, now: now(), can: sessionCan });
