import { inventoryRules } from "@/lib/inventory-rules";

/**
 * Stock tracking switch.
 *
 * While this is `false`:
 * - a product is sold whenever it is available (`isAvailable`), its category
 *   is active and its shop is active; its stock quantity is never checked;
 * - checkout deducts no stock, and the order is marked `stockReserved: false`
 *   so its cancellation, packing and returns leave stock untouched too (orders
 *   placed while tracking was on still give their stock back);
 * - one order can hold at most `UNTRACKED_LINE_LIMIT` of each product;
 * - low-stock thresholds raise no warnings, and no product is shown as
 *   "out of stock" or "low stock".
 *
 * Stock quantities and thresholds are still stored and owners can still edit
 * them. Set this back to `true` to restore the stock-checked behaviour.
 */
const STOCK_TRACKING = false;

export const { STOCK_TRACKING_ENABLED, stockCovers, stockLimit, weightMax } =
  inventoryRules(STOCK_TRACKING);

export { UNTRACKED_LINE_LIMIT } from "@/lib/inventory-rules";
