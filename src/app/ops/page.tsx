import { prisma } from "@/lib/prisma";
import { OpsConsoleClient } from "@/components/OpsConsoleClient";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const [orders, webhookEvents, idempotencyRecords] = await Promise.all([
    prisma.order.findMany({
      include: {
        items: true,
        transactions: { orderBy: { createdAt: "desc" } },
        events: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.webhookEvent.findMany({
      orderBy: { receivedAt: "desc" },
      take: 30,
    }),
    prisma.idempotencyRecord.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        key: true,
        method: true,
        path: true,
        requestHash: true,
        status: true,
        statusCode: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <OpsConsoleClient
        initialOrders={JSON.parse(JSON.stringify(orders))}
        initialWebhooks={JSON.parse(JSON.stringify(webhookEvents))}
        initialIdempotency={JSON.parse(JSON.stringify(idempotencyRecords))}
      />
    </div>
  );
}
