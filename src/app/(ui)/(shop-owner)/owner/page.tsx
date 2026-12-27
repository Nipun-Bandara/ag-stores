import { PageHeader } from "@/components/ui/page-header";
import { BilingualText } from "@/features/i18n/components/bilingual-text";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import type { Metadata } from "next";

import Link from "next/link";

import { UserRole } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/server";
import { getOwnerDashboard } from "@/services/owner-dashboard.service";
import { Card, SummaryCard } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { buttonVariants } from "@/components/ui/button";
import { STOCK_TRACKING_ENABLED } from "@/lib/inventory";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Owner dashboard")} | AG Stores` };
}

export default async function OwnerDashboardPage() {
  const t = await getServerText();
  const user = await requireRole(UserRole.SHOP_OWNER, "/owner");
  const dashboard = await getOwnerDashboard(user);
  const metrics = [
    {
      key: "orders-today",
      label: "Orders today",
      value: dashboard.ordersToday,
    },
    { key: "pending", label: "Pending orders", value: dashboard.pendingOrders },
    { key: "preparing", label: "Preparing", value: dashboard.preparingOrders },
    {
      key: "ready",
      label: "Ready for delivery",
      value: dashboard.readyForDelivery,
    },
    {
      key: "out-for-delivery",
      label: "Out for delivery",
      value: dashboard.outForDelivery,
    },
    {
      key: "delivered-today",
      label: "Delivered today",
      value: dashboard.deliveredToday,
    },
    {
      key: "revenue-today",
      label: "Today's revenue",
      value: `LKR ${dashboard.revenueToday}`,
    },
    ...(STOCK_TRACKING_ENABLED
      ? [
          {
            key: "low-stock",
            label: "Low-stock products",
            value: dashboard.lowStockProducts.length,
          },
        ]
      : []),
  ] as const;

  return (
    <section className="min-w-0 w-full">
      <PageHeader
        eyebrow={user.name}
        title={t("Shop owner dashboard")}
        description={t("Track order activity and manage your shop catalog.")}
        actions={
          <Link
            href="/owner/orders"
            aria-label={t("Open order workflow")}
            className={buttonVariants()}
          >
            {t("Manage orders")}
          </Link>
        }
      />
      <section className="mt-8" aria-labelledby="shop-summary-heading">
        <h2 id="shop-summary-heading" className="section-title">
          <Text value={"Shop overview "} />
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          <Text
            value={
              "Workflow counts are current. Daily totals use Sri Lanka time, and revenue includes delivered orders only. "
            }
          />
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {metrics.map((metric) => (
            <SummaryCard
              key={metric.key}
              label={<Text value={metric.label} />}
              value={metric.value}
              data-testid={`owner-dashboard-metric-${metric.key}`}
            />
          ))}
        </div>
      </section>

      {STOCK_TRACKING_ENABLED ? (
        <section className="mt-8" aria-labelledby="low-stock-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="low-stock-heading" className="section-title">
                <Text value={"Low-stock products "} />
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                <Text
                  value={
                    "Products with remaining stock at or below their configured threshold. "
                  }
                />
              </p>
            </div>
            <Link
              href="/owner/products?inventoryStatus=LOW_STOCK"
              className="text-sm font-medium underline"
            >
              <Text value={"Review inventory "} />
            </Link>
          </div>
          {dashboard.lowStockProducts.length ? (
            <Card className="gap-0 mt-4 overflow-hidden">
              <ul className="divide-y" data-testid="low-stock-products">
                {dashboard.lowStockProducts.map((product) => (
                  <li
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <p className="font-medium">
                        <BilingualText
                          english={product.nameEn}
                          sinhala={product.nameSi}
                        />
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {product.shopName}
                      </p>
                    </div>
                    <p className="text-sm">
                      <span className="font-semibold">
                        {product.stockQuantity}{" "}
                        <Text
                          value={product.sellingUnit === "KG" ? "kg" : "units"}
                        />
                      </span>{" "}
                      <Text value={"in stock · threshold "} />
                      {product.lowStockThreshold}{" "}
                      <Text
                        value={product.sellingUnit === "KG" ? "kg" : "units"}
                      />
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Empty className="mt-4">
              <EmptyHeader>
                <EmptyTitle>
                  <Text value={"No products are currently low on stock. "} />
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            [
              "Orders",
              "/owner/orders",
              "Review and prepare customer orders.",
              "Open workflow",
            ],
            [
              "Products",
              "/owner/products",
              "Manage products, prices, and stock.",
              "Open inventory",
            ],
            [
              "Categories",
              "/owner/categories",
              "Organize the storefront catalog.",
              "Open catalog setup",
            ],
            [
              "Reports",
              "/owner/reports",
              "Review order, revenue, delivery, and inventory summaries.",
              "Open reports",
            ],
          ] as const
        ).map(([title, href, description, accessibleLabel]) => (
          <Link
            key={href}
            href={href}
            aria-label={t(accessibleLabel)}
            className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Card className="h-full gap-0 p-5">
              <h2 className="font-semibold">
                <Text value={title} />
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                <Text value={description} />
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
