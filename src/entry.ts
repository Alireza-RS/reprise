// The one switch between the app and the holding page.
//
// While the app is being built, the public link serves the holding page
// (the build sets REPRISE_HOLDING=1 for that deployment only). Everything
// else, tests included, gets the app. The constant is fixed at build time,
// so the branch not taken is left out of the files altogether.
declare const __HOLDING__: boolean;

if (__HOLDING__) void import('./holding');
else void import('./main');
