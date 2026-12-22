import { PageHeader } from "@/components/ui/page-header";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import type { Metadata } from "next";

import { UserRole } from "@/generated/prisma/client";
import { CategoryManager } from "@/features/owner/components/category-manager";
import { requireRole } from "@/lib/auth/server";
import { getOwnerCategoryManagement } from "@/services/category.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Categories")} | AG Stores` };
}

export default async function OwnerCategoriesPage() {
  const user = await requireRole(UserRole.SHOP_OWNER, "/owner/categories");
  const data = await getOwnerCategoryManagement(user);

  return (
    <section className="min-w-0 w-full">
      <PageHeader
        title={<Text value={"Product categories "} />}
        description={
          <Text
            value={"Organize each shop's products in English and Sinhala. "}
          />
        }
      />
      <CategoryManager initialData={data} />
    </section>
  );
}
