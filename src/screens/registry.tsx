import type { ComponentType } from 'preact';
import { OVER_HOME } from '../app/router';

/** Screens added by later parts of the app, by the first word of their address. */
export const SCREENS: Record<string, ComponentType<{ args: string[] }>> = {};

export function registerScreen(name: string, component: ComponentType<{ args: string[] }>): void {
  SCREENS[name] = component;
}

/** The screens the app's frame always has, whatever parts have been added. */
const CORE_SCREENS = [
  '',
  ...OVER_HOME,
  'session',
  'setup',
  'songs',
  'song',
  'practise',
  'settings',
  'roadmap',
  'why',
];

/**
 * Whether an address leads to a screen that exists in this build. The app is
 * published while it is still being built, so a link to a part that is not
 * there yet is left out, or marked as not built, instead of leading nowhere.
 */
export function isBuilt(name: string): boolean {
  return CORE_SCREENS.includes(name) || name in SCREENS;
}
