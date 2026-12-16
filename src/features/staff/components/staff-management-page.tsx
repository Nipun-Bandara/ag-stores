import { PageHeader } from "@/components/ui/page-header";
import { getOrderStaff } from "@/services/order-staff.service";
import { getServerText } from "@/lib/i18n/server";
import { StaffManager } from "./staff-manager";
import type { AuthenticatedUser } from "@/types/auth";
export async function StaffManagementPage({
  user,
}: {
  user: AuthenticatedUser;
}) {
  const [data, t] = await Promise.all([getOrderStaff(user), getServerText()]);
  return (
    <section className="w-full min-w-0">
      <PageHeader
        title={t("Order staff")}
        description={t(
          "Give each order handler their own account with access to their assigned shop.",
        )}
      />
      <StaffManager data={data} />
    </section>
  );
}
