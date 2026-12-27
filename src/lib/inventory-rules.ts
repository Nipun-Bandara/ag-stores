import { displayWeight } from "@/lib/quantity";

/**
 * Most of one product (units or kg) a customer can put in one order while
 * stock tracking is off, when no stock level limits it. It keeps order totals
 * within what the database stores and stops mistyped, unfulfillable orders.
 */
export const UNTRACKED_LINE_LIMIT = 1000;

/**
 * Stock rules for one setting of the stock tracking switch. The app uses the
 * setting in `@/lib/inventory`; tests can build either one.
 */
export function inventoryRules(enabled: boolean) {
  /** The most of a product one order can hold: its stock, or the fixed limit. */
  function stockLimit(stock: number): number {
    return enabled ? stock : UNTRACKED_LINE_LIMIT;
  }

  /** True when `quantity` is within the product's order limit. */
  function stockCovers(stock: number, quantity: number): boolean {
    return quantity <= stockLimit(stock);
  }

  /** The order limit as a weight input's `max`, in the selected unit. */
  function weightMax(stock: number, unit: "kg" | "g"): string {
    return displayWeight(stockLimit(stock), unit);
  }

  return {
    STOCK_TRACKING_ENABLED: enabled,
    stockCovers,
    stockLimit,
    weightMax,
  };
}
