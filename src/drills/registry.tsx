import type { ComponentType } from 'preact';
import { FindNote } from './FindNote';
import { NameNote } from './NameNote';
import type { DrillProps } from './types';
import { WaitChunk, WholeSong } from './WaitChunk';
import { Why } from './Why';

/** Every drill the app can run, by the name skills use for it. Later parts of the app add to this. */
export const DRILLS: Record<string, ComponentType<DrillProps>> = {
  'name-note': NameNote,
  'find-note': FindNote,
  'wait-chunk': WaitChunk,
  'whole-song': WholeSong,
  why: Why,
};

export function registerDrill(name: string, component: ComponentType<DrillProps>): void {
  DRILLS[name] = component;
}

export function hasDrill(name: string): boolean {
  return name in DRILLS;
}
