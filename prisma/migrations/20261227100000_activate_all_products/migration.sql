-- Stock tracking is switched off (see STOCK_TRACKING_ENABLED in
-- src/lib/inventory.ts): a product is now sold whenever it is available, so
-- every existing product is made available once. Stock levels and low-stock
-- thresholds are left exactly as they are. Owners can still hide a product.
UPDATE "products" SET "isAvailable" = TRUE WHERE "isAvailable" = FALSE;
