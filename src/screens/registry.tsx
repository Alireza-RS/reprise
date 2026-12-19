import type { ComponentType } from 'preact';

/** Screens added by later parts of the app, by the first word of their address. */
export const SCREENS: Record<string, ComponentType<{ args: string[] }>> = {};

export function registerScreen(name: string, component: ComponentType<{ args: string[] }>): void {
  SCREENS[name] = component;
}
