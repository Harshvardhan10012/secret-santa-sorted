// Secret Santa draw: give every person exactly one recipient.
// Nobody draws themselves, and nobody draws someone they are excluded from
// (exclusions work both ways, e.g. a couple who already buy for each other).

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * @param {string[]} ids member ids
 * @param {Array<[string, string]>} exclusions pairs that must not draw each other
 * @param {() => number} rand random source in [0, 1)
 * @returns {Record<string, string> | null} giver id -> receiver id, or null if impossible
 */
export function drawPairs(ids, exclusions = [], rand = Math.random) {
  const banned = new Set();
  for (const [a, b] of exclusions) {
    banned.add(`${a}>${b}`);
    banned.add(`${b}>${a}`);
  }
  const ok = (giver, receiver) => giver !== receiver && !banned.has(`${giver}>${receiver}`);
  const options = (giver) => ids.filter((r) => ok(giver, r)).length;

  // Shuffle first so ties stay random, then place the most constrained people first.
  const givers = shuffle(ids, rand).sort((a, b) => options(a) - options(b));
  const used = new Set();
  const result = {};
  let steps = 0;

  const place = (i) => {
    if (i === givers.length) return true;
    if (++steps > 200_000) return false;
    const giver = givers[i];
    for (const receiver of shuffle(ids.filter((r) => !used.has(r) && ok(giver, r)), rand)) {
      used.add(receiver);
      result[giver] = receiver;
      if (place(i + 1)) return true;
      used.delete(receiver);
      delete result[giver];
    }
    return false;
  };

  return place(0) ? result : null;
}
