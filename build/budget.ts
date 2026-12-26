// How much the plugin's one file of code may weigh.
//
// Obsidian's own sync carries no file over 5 MB on its smaller plan
// (https://obsidian.md/help/sync/plans). A plugin whose code is bigger than
// that does not arrive on a second device. What is big and is not code
// (recordings, long lists) belongs in a file beside it or is fetched when it
// is wanted.

/** The most main.js may weigh, in bytes: well under the limit, so that the limit is seen coming. */
export const MAIN_BUDGET = 4_500_000;

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(2);

/** Why a file of this size must not go out, or null when it may. */
export function overBudget(bytes: number, budget = MAIN_BUDGET): string | null {
  if (bytes <= budget) return null;
  return (
    `main.js weighs ${megabytes(bytes)} MB, and the most it may weigh is ${megabytes(budget)} MB. ` +
    'Obsidian’s own sync carries no file over 5 MB on its smaller plan. ' +
    'Put what is big and is not code into a file beside it (see build/piano.ts), or fetch it when it is wanted.'
  );
}
