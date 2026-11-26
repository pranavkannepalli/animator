// A per-frame time budget for lazy work. `cost` performs the work for one item and
// returns the milliseconds it took; items are processed in order and the first is
// always taken, then no more once the budget is spent. Returns how many were taken.
export function takeWithinBudget<T>(
  items: readonly T[],
  cost: (item: T) => number,
  budgetMs: number,
): number {
  let spent = 0;
  let taken = 0;
  for (const item of items) {
    if (taken > 0 && spent >= budgetMs) break;
    spent += cost(item);
    taken += 1;
  }
  return taken;
}
