import { prisma } from "@/lib/prisma";
import { CartCheckoutClient } from "@/components/CartCheckoutClient";

export const dynamic = "force-dynamic";

export default async function CartPage() {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { priceClp: "asc" },
    take: 2,
  });

  return <CartCheckoutClient fallbackProducts={products} />;
}
