// Lays two lists side by side, so that what belongs together stands together
// and both keep their order: the words of a song as two people heard them, or
// the lines of a text before and after a change.

/**
 * The pairs, as places in both lists. `worth` says how much two of them are alike, and 0 when they are
 * not to be paired. `run` is what it is worth when the pair after a pair follows it at once in both
 * lists. Of several ways that are equally good the one is taken that pairs early.
 */
export function pairUp(
  mine: number,
  theirs: number,
  worth: (mine: number, theirs: number) => number,
  run = 0,
): [number, number][] {
  // The best that can be reached from each pair of places on, and the best when these two are a pair.
  const wide = theirs + 1;
  const best = new Float32Array((mine + 1) * wide);
  const paired = new Float32Array((mine + 1) * wide);
  for (let i = mine - 1; i >= 0; i -= 1)
    for (let k = theirs - 1; k >= 0; k -= 1) {
      const here = i * wide + k;
      const after = here + wide + 1;
      const its = worth(i, k);
      const goesOn = paired[after]! > 0 ? paired[after]! + run : 0;
      if (its > 0) paired[here] = its + Math.max(best[after]!, goesOn);
      best[here] = Math.max(best[here + wide]!, best[here + 1]!, paired[here]!);
    }
  const out: [number, number][] = [];
  let [i, k] = [0, 0];
  let isRun = false;
  while (i < mine && k < theirs) {
    const here = i * wide + k;
    if (paired[here]! > 0 && (isRun || paired[here] === best[here])) {
      out.push([i, k]);
      const after = here + wide + 1;
      isRun = run > 0 && paired[after]! > 0 && paired[after]! + run >= best[after]!;
      i += 1;
      k += 1;
    } else if (best[here] === best[here + wide]) i += 1;
    else k += 1;
  }
  return out;
}
