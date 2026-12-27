-- Records whether checkout deducted stock for an order, so cancellations,
-- packing and returns only give back or adjust stock that was really taken,
-- whatever STOCK_TRACKING_ENABLED says at the time. Every existing order was
-- placed while stock was deducted at checkout, hence the TRUE default.
ALTER TABLE "orders" ADD COLUMN "stockReserved" BOOLEAN NOT NULL DEFAULT TRUE;
