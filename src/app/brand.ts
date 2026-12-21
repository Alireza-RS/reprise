import brand from '../../brand.json';

/** The app's name lives in brand.json so it can be changed in one place. */
export const APP_NAME: string = brand.name;
export const APP_TAGLINE: string = brand.tagline;
export const APP_DESCRIPTION: string = brand.description;

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;
declare const __BUILD_COMMIT__: string;
declare const __SOURCE_URL__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
/** The commit the published files were built from; empty for a build made by hand. */
export const BUILD_COMMIT: string = typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : '';
/**
 * The page the code of this copy is kept on. A copy published from someone's
 * own fork names that fork, so its visitors are sent to the code they are running.
 */
export const SOURCE_URL: string = typeof __SOURCE_URL__ === 'string' ? __SOURCE_URL__ : '';
