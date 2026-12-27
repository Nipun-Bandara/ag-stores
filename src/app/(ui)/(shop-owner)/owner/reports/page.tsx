import { PageHeader } from "@/components/ui/page-header";
import { BilingualText } from "@/features/i18n/components/bilingual-text";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import type { Metadata } from "next";

import { UserRole } from "@/generated/prisma/client";
import { OrderStatusBadge } from "@/features/orders/order-status-badge";
import { ReportExportButton } from "@/features/owner/components/report-export-button";
import { ReportFilters } from "@/features/owner/components/report-filters";
import { requireRole } from "@/lib/auth/server";
import { getOwnerReports } from "@/services/owner-report.service";
import { ownerReportFiltersSchema } from "@/validations/owner-report";
import { Alert } from "@/components/ui/alert";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Card, SummaryCard } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { STOCK_TRACKING_ENABLED } from "@/lib/inventory";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Reports")} | AG Stores` };
}

interface OwnerReportsPageProps {
  searchParams: Promise<{
    from?: string | string[];
    to?: string | string[];
    status?: string | string[];
  }>;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerReportsPage({
  searchParams,
}: OwnerReportsPageProps) {
  const t = await getServerText();
  const user = await requireRole(UserRole.SHOP_OWNER, "/owner/reports");
  const query = await searchParams;
  const rawFilters = {
    ...(first(query.from) ? { from: first(query.from) } : {}),
    ...(first(query.to) ? { to: first(query.to) } : {}),
    ...(first(query.status) ? { status: first(query.status) } : {}),
  };
  const parsed = ownerReportFiltersSchema.safeParse(rawFilters);
  const reports = await getOwnerReports(
    user,
    parsed.success ? parsed.data : {},
  );
  const revenueByDate = new Map(
    reports.dailyRevenue.map((metric) => [metric.date, metric.revenue]),
  );

  return (
    <section className="min-w-0 w-full">
      <PageHeader
        title={<Text value="Reports" />}
        description={
          <Text value="Basic order, revenue, delivery, product, and stock reporting for your shops." />
        }
        actions={<ReportExportButton report={reports} />}
      />
      <div className="mt-6">
        <ReportFilters
          key={`${reports.filters.from}:${reports.filters.to}:${reports.filters.status ?? ""}`}
          from={reports.filters.from}
          to={reports.filters.to}
          initialStatus={reports.filters.status}
        />
      </div>
      {!parsed.success ? (
        <Alert variant="destructive" role="alert" className="mt-3">
          <Text
            value={"Invalid report filters were reset to the default range. "}
          />
        </Alert>
      ) : null}

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["orders", "Total orders", reports.summary.totalOrders],
          [
            "revenue",
            "Delivered revenue",
            `LKR ${reports.summary.totalRevenue}`,
          ],
          [
            "completed",
            "Completed deliveries",
            reports.summary.completedDeliveries,
          ],
          ["failed", "Failed deliveries", reports.summary.failedDeliveries],
        ].map(([key, label, value]) => (
          <SummaryCard
            key={key}
            data-testid={`owner-report-${key}`}
            label={<Text value={String(label)} />}
            value={value}
          />
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card as="section" className="gap-0 p-5">
          <h2 className="section-title">
            <Text value={"Daily orders and revenue"} />
          </h2>
          {reports.dailyOrders.length ? (
            <div className="mt-4 overflow-x-auto">
              <Table responsive className="min-w-full text-left text-sm">
                <TableHeader className="border-b text-muted-foreground">
                  <TableRow>
                    <TableHead className="py-2 font-medium">
                      <Text value={"Date"} />
                    </TableHead>
                    <TableHead className="py-2 font-medium">
                      <Text value={"Orders"} />
                    </TableHead>
                    <TableHead className="py-2 font-medium">
                      <Text value={"Revenue"} />
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y">
                  {reports.dailyOrders.map((metric) => (
                    <TableRow key={metric.date} data-testid="daily-report-row">
                      <TableCell mobileLabel={t("Date")} className="py-3">
                        {metric.date}
                      </TableCell>
                      <TableCell mobileLabel={t("Orders")} className="py-3">
                        {metric.orders}
                      </TableCell>
                      <TableCell mobileLabel={t("Revenue")} className="py-3">
                        LKR {revenueByDate.get(metric.date) ?? "0.00"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty className="mt-4">
              <EmptyHeader>
                <EmptyTitle>
                  <Text value={"No orders were found for this period. "} />
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </Card>

        <Card as="section" className="gap-0 p-5">
          <h2 className="section-title">
            <Text value={"Orders by status"} />
          </h2>
          {reports.ordersByStatus.length ? (
            <ul className="mt-4 divide-y">
              {reports.ordersByStatus.map((metric) => (
                <li
                  key={metric.status}
                  className="flex justify-between gap-4 py-3 text-sm"
                >
                  <span>
                    <OrderStatusBadge status={metric.status} />
                  </span>
                  <span className="font-semibold">{metric.orders}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty className="mt-4">
              <EmptyHeader>
                <EmptyTitle>
                  <Text value={"No status totals are available. "} />
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </Card>

        <Card as="section" className="gap-0 p-5">
          <h2 className="section-title">
            <Text value={"Best-selling products"} />
          </h2>
          {reports.bestSellingProducts.length ? (
            <ol className="mt-4 divide-y">
              {reports.bestSellingProducts.map((product) => (
                <li
                  key={`${product.productId}:${product.sellingUnit ?? "UNIT"}`}
                  className="flex justify-between gap-4 py-3 text-sm"
                >
                  <span>
                    <span className="font-medium">
                      <BilingualText
                        english={product.nameEn}
                        sinhala={product.nameSi}
                      />
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {product.shopName}
                    </span>
                  </span>
                  <span className="font-semibold">
                    {product.quantitySold}{" "}
                    <Text
                      value={product.sellingUnit === "KG" ? "kg" : "units"}
                    />{" "}
                    <Text value={"sold "} />
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty className="mt-4">
              <EmptyHeader>
                <EmptyTitle>
                  <Text
                    value={"No product sales were found for this period. "}
                  />
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </Card>

        {STOCK_TRACKING_ENABLED ? (
          <Card as="section" className="gap-0 p-5">
            <h2 className="section-title">
              <Text value={"Low-stock products"} />
            </h2>
            {reports.lowStockProducts.length ? (
              <ul className="mt-4 divide-y">
                {reports.lowStockProducts.map((product) => (
                  <li
                    key={product.productId}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <span>
                      <span className="font-medium">
                        <BilingualText
                          english={product.nameEn}
                          sinhala={product.nameSi}
                        />
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {product.shopName}
                      </span>
                    </span>
                    <span>
                      {product.stockQuantity}{" "}
                      <Text
                        value={product.sellingUnit === "KG" ? "kg" : "units"}
                      />{" "}
                      / {product.lowStockThreshold}{" "}
                      <Text
                        value={product.sellingUnit === "KG" ? "kg" : "units"}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty className="mt-4">
                <EmptyHeader>
                  <EmptyTitle>
                    <Text value={"No products are currently low on stock. "} />
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </Card>
        ) : null}
      </div>
    </section>
  );
}
