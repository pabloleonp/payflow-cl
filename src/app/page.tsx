import { prisma } from "@/lib/prisma";
import { LandingHeroClient } from "@/components/LandingHeroClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { priceClp: "asc" },
  });

  return <LandingHeroClient products={products} />;
}
