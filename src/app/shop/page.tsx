import { prisma } from "@/lib/prisma";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { priceClp: "asc" },
  });

  return <CatalogClient products={products} initialQuery={q ?? ""} />;
}
