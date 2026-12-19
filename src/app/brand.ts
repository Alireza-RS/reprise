import brand from '../../brand.json';

/** The app's name lives in brand.json so it can be changed in one place. */
export const APP_NAME: string = brand.name;
export const APP_TAGLINE: string = brand.tagline;
export const APP_DESCRIPTION: string = brand.description;

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
