import { PageHeader } from "@/components/ui/page-header";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import type { Metadata } from "next";

import { UserRole } from "@/generated/prisma/client";
import { AddressManager } from "@/features/account/components/address-manager";
import { requireRole } from "@/lib/auth/server";
import { listCustomerAddresses } from "@/services/customer-address.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Delivery addresses")} | AG Stores` };
}

export default async function AddressesPage() {
  const user = await requireRole(UserRole.CUSTOMER, "/account/addresses");
  const addresses = await listCustomerAddresses(user);

  return (
    <section className="min-w-0 w-full">
      <PageHeader
        title={<Text value={"Delivery addresses "} />}
        description={
          <Text
            value={
              "Save delivery locations and choose the default used at checkout. "
            }
          />
        }
      />
      <AddressManager initialAddresses={addresses} />
    </section>
  );
}
