import { inventoryRules } from "@/lib/inventory-rules";

/**
 * Stock tracking switch.
 *
 * While this is `false`:
 * - a product is sold whenever it is available (`isAvailable`), its category
 *   is active and its shop is active; its stock quantity is never checked;
 * - checkout, packing, cancellations and returns leave stock levels exactly as
 *   they are (nothing is reserved, deducted or restored);
 * - low-stock thresholds raise no warnings, and no product is shown as
 *   "out of stock" or "low stock".
 *
 * Stock quantities and thresholds are still stored and owners can still edit
 * them. Set this back to `true` to restore the stock-checked behaviour.
 */
const STOCK_TRACKING = false;

export const {
  STOCK_TRACKING_ENABLED,
  stockCovers,
  stockLimit,
  weightMax,
  weightErrorText,
} = inventoryRules(STOCK_TRACKING);
