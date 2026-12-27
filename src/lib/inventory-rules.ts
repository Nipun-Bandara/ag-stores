import { displayWeight } from "@/lib/quantity";

/**
 * Stock rules for one setting of the stock tracking switch. The app uses the
 * setting in `@/lib/inventory`; tests can build either one.
 */
export function inventoryRules(enabled: boolean) {
  /** True when `stock` covers `quantity`; always true while tracking is off. */
  function stockCovers(stock: number, quantity: number): boolean {
    return !enabled || quantity <= stock;
  }

  /** The most that can be ordered, or `undefined` (no cap) while tracking is off. */
  function stockLimit(stock: number): number | undefined {
    return enabled ? stock : undefined;
  }

  /** The `max` of a weight input: the stock level, or none while tracking is off. */
  function weightMax(stock: number, unit: "kg" | "g"): string | undefined {
    const limit = stockLimit(stock);
    return limit === undefined ? undefined : displayWeight(limit, unit);
  }

  /** English text (for `translate`) of the invalid-weight message. */
  function weightErrorText(unit: "kg" | "g"): string {
    if (enabled)
      return unit === "kg"
        ? "Enter at least {minimum} kg, up to {maximum} kg, with at most 3 decimal places."
        : "Enter a whole number of grams from {minimum} g to {maximum} g.";
    return unit === "kg"
      ? "Enter at least {minimum} kg, with at most 3 decimal places."
      : "Enter a whole number of grams, at least {minimum} g.";
  }

  return {
    STOCK_TRACKING_ENABLED: enabled,
    stockCovers,
    stockLimit,
    weightMax,
    weightErrorText,
  };
}
