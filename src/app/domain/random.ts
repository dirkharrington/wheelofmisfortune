/** Fills the array with random 32-bit values, like `crypto.getRandomValues`. */
export type FillRandom = (array: Uint32Array<ArrayBuffer>) => Uint32Array<ArrayBuffer>;

const RANGE = 2 ** 32;

/**
 * A uniform integer in [0, n), by rejection sampling (ADR 0003): values at or above the largest multiple of n below
 * 2^32 are drawn again, so every result has exactly the same chance. Returns 0 when n is below 2 or not an integer.
 */
export function randomIndex(n: number, fill: FillRandom): number {
  if (!Number.isInteger(n) || n < 2) return 0;
  const limit = RANGE - (RANGE % n);
  const buffer = new Uint32Array(1);
  for (;;) {
    for (const value of fill(buffer)) {
      if (value < limit) return value % n;
    }
  }
}

/** A uniform fraction in [0, 1) in steps of 1/1000. */
export function randomFraction(fill: FillRandom): number {
  return randomIndex(1000, fill) / 1000;
}

/** An index with a chance of exactly its weight out of the total: one draw, then a walk along the running sum. */
export function drawWeighted(weights: readonly number[], fill: FillRandom): number {
  let left = randomIndex(
    weights.reduce((sum, weight) => sum + weight, 0),
    fill,
  );
  return weights.findIndex((weight) => {
    left -= weight;
    return left < 0;
  });
}

/** 0 to n - 1 in an order where every order is equally likely: each goes into any gap among those before it. */
export function shuffled(n: number, fill: FillRandom): number[] {
  const order: number[] = [];
  for (let i = 0; i < n; i += 1) order.splice(randomIndex(i + 1, fill), 0, i);
  return order;
}

/**
 * Indexes in the order drawn, none twice: each draw is drawWeighted over those still left. Stops when nothing is left.
 */
export function drawMany(weights: readonly number[], count: number, fill: FillRandom): number[] {
  const left = weights.map((weight, index) => ({ weight, index }));
  const drawn: number[] = [];
  while (drawn.length < count && left.length > 0) {
    const pick = drawWeighted(
      left.map((entry) => entry.weight),
      fill,
    );
    drawn.push(...left.splice(pick, 1).map((entry) => entry.index));
  }
  return drawn;
}

/**
 * 0 to n - 1 dealt round the teams in a shuffled order, so sizes differ by at most one and anyone is as likely as
 * anyone else to be on a larger team. Weights play no part. Never more teams than there are to share out.
 */
export function splitTeams(n: number, teams: number, fill: FillRandom): number[][] {
  const count = Math.max(Math.min(Math.floor(teams), n), 0);
  const order = count > 0 ? shuffled(n, fill) : [];
  return Array.from({ length: count }, (_, team) => order.filter((_, i) => i % count === team));
}
