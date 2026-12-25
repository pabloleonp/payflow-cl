import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PRODUCTS = [
  {
    sku: "CL-KBD-001",
    name: "Teclado Mecánico Keychron K2 Pro (ISO Español)",
    description:
      "Teclado inalámbrico hot-swap con switches táctiles, retroiluminación RGB y layout español latinoamericano.",
    category: "Periféricos",
    priceClp: 119990,
    stock: 18,
    badge: "Más vendido",
  },
  {
    sku: "CL-MON-002",
    name: "Monitor Dell UltraSharp 27\" 4K USB-C Hub",
    description:
      "Panel IPS 4K con entrega de energía USB-C 90W, calibración de color de fábrica y base ergonómica.",
    category: "Monitores",
    priceClp: 489990,
    stock: 9,
    badge: "Pro",
  },
  {
    sku: "CL-AUD-003",
    name: "Audífonos Sony WH-1000XM5 Cancelación Activa",
    description:
      "Cancelación de ruido líder de la industria, 30 horas de batería y conexión multipunto para trabajo híbrido.",
    category: "Audio",
    priceClp: 299990,
    stock: 14,
    badge: "Envío gratis",
  },
  {
    sku: "CL-MOU-004",
    name: "Mouse Logitech MX Master 3S Grafito",
    description:
      "Sensor de 8000 DPI que funciona sobre vidrio, rueda electromagnética MagSpeed y clics silenciosos.",
    category: "Periféricos",
    priceClp: 94990,
    stock: 25,
    badge: null,
  },
  {
    sku: "CL-DOC-005",
    name: "Dock Thunderbolt 4 CalDigit TS4 (18 Puertos)",
    description:
      "Expansión profesional con 2.5GbE Ethernet, carga de 98W, lectores SD/microSD UHS-II y doble salida 4K.",
    category: "Accesorios",
    priceClp: 359990,
    stock: 6,
    badge: "Stock limitado",
  },
  {
    sku: "CL-SUB-006",
    name: "Plan DevTools Pro Anual (Licencia Equipo)",
    description:
      "Suscripción anual con facturación electrónica chilena (boleta/factura afecta a IVA) y soporte prioritario.",
    category: "Software",
    priceClp: 59990,
    stock: 100,
    badge: "Digital",
  },
];

async function main() {
  console.log("Seeding PayFlow CL database...");

  for (const product of PRODUCTS) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {
        name: product.name,
        description: product.description,
        category: product.category,
        priceClp: product.priceClp,
        badge: product.badge,
      },
      create: product,
    });
  }

  const existingOrders = await prisma.order.count();
  if (existingOrders === 0) {
    const kbd = await prisma.product.findUniqueOrThrow({
      where: { sku: "CL-KBD-001" },
    });
    const mou = await prisma.product.findUniqueOrThrow({
      where: { sku: "CL-MOU-004" },
    });
    const sub = await prisma.product.findUniqueOrThrow({
      where: { sku: "CL-SUB-006" },
    });

    // Orden 1: Autorizada via Webpay Plus
    const total1 = kbd.priceClp + mou.priceClp;
    const net1 = Math.round(total1 / 1.19);
    const tax1 = total1 - net1;

    const order1 = await prisma.order.create({
      data: {
        buyOrder: "PF-2026-SEED001",
        sessionId: "sess-seed-001",
        customerName: "Camila Rojas Morales",
        customerEmail: "camila.rojas@empresa.cl",
        customerRut: "18.452.919-K",
        status: "AUTHORIZED",
        provider: "WEBPAY_PLUS",
        subtotalClp: net1,
        taxClp: tax1,
        totalClp: total1,
        items: {
          create: [
            {
              productId: kbd.id,
              sku: kbd.sku,
              name: kbd.name,
              unitPriceClp: kbd.priceClp,
              quantity: 1,
              lineTotalClp: kbd.priceClp,
            },
            {
              productId: mou.id,
              sku: mou.sku,
              name: mou.name,
              unitPriceClp: mou.priceClp,
              quantity: 1,
              lineTotalClp: mou.priceClp,
            },
          ],
        },
        transactions: {
          create: {
            provider: "WEBPAY_PLUS",
            mode: "SANDBOX",
            externalToken: "01ab_seed_token_authorized_001",
            status: "AUTHORIZED",
            amountClp: total1,
            authorizationCode: "1213",
            responseCode: 0,
            paymentTypeCode: "VN",
            installmentsNumber: 0,
            cardLast4: "6623",
            vci: "TSY",
            committedAt: new Date(Date.now() - 1000 * 60 * 90),
          },
        },
        events: {
          create: [
            {
              fromStatus: null,
              toStatus: "CREATED",
              actor: "CUSTOMER",
              reason: "Orden creada desde checkout",
            },
            {
              fromStatus: "CREATED",
              toStatus: "PENDING_PAYMENT",
              actor: "SYSTEM",
              reason: "Transacción creada en Transbank Webpay Plus",
            },
            {
              fromStatus: "PENDING_PAYMENT",
              toStatus: "AUTHORIZED",
              actor: "WEBPAY_CALLBACK",
              reason: "Commit exitoso (response_code=0, auth=1213)",
            },
          ],
        },
      },
    });

    // Orden 2: Reembolsada tras autorización
    const total2 = sub.priceClp;
    const net2 = Math.round(total2 / 1.19);
    const tax2 = total2 - net2;

    const order2 = await prisma.order.create({
      data: {
        buyOrder: "PF-2026-SEED002",
        sessionId: "sess-seed-002",
        customerName: "Matías Fuentes Silva",
        customerEmail: "matias.fuentes@startup.cl",
        customerRut: "17.209.441-4",
        status: "REFUNDED",
        provider: "WEBPAY_PLUS",
        subtotalClp: net2,
        taxClp: tax2,
        totalClp: total2,
        refundedClp: total2,
        items: {
          create: [
            {
              productId: sub.id,
              sku: sub.sku,
              name: sub.name,
              unitPriceClp: sub.priceClp,
              quantity: 1,
              lineTotalClp: sub.priceClp,
            },
          ],
        },
        transactions: {
          create: {
            provider: "WEBPAY_PLUS",
            mode: "SANDBOX",
            externalToken: "01ab_seed_token_refunded_002",
            status: "REFUNDED",
            amountClp: total2,
            authorizationCode: "4821",
            responseCode: 0,
            paymentTypeCode: "VD",
            installmentsNumber: 0,
            cardLast4: "7763",
            vci: "TSY",
            committedAt: new Date(Date.now() - 1000 * 60 * 240),
          },
        },
        events: {
          create: [
            {
              fromStatus: null,
              toStatus: "CREATED",
              actor: "CUSTOMER",
              reason: "Orden creada desde checkout",
            },
            {
              fromStatus: "CREATED",
              toStatus: "PENDING_PAYMENT",
              actor: "SYSTEM",
              reason: "Transacción iniciada en Webpay Plus",
            },
            {
              fromStatus: "PENDING_PAYMENT",
              toStatus: "AUTHORIZED",
              actor: "WEBPAY_CALLBACK",
              reason: "Pago autorizado (Débito Redcompra)",
            },
            {
              fromStatus: "AUTHORIZED",
              toStatus: "REFUNDED",
              actor: "ADMIN",
              reason: "Anulación total ejecutada vía API de reembolsos",
            },
          ],
        },
      },
    });

    await prisma.webhookEvent.createMany({
      data: [
        {
          eventId: "evt_seed_001",
          provider: "MERCADOPAGO_SIM",
          eventType: "payment.authorized",
          orderId: order1.id,
          buyOrder: order1.buyOrder,
          signatureValid: true,
          status: "PROCESSED",
          payloadJson: JSON.stringify({
            id: "evt_seed_001",
            type: "payment.authorized",
            buyOrder: order1.buyOrder,
            amountClp: total1,
          }),
          processedAt: new Date(Date.now() - 1000 * 60 * 88),
        },
        {
          eventId: "evt_seed_002",
          provider: "MERCADOPAGO_SIM",
          eventType: "payment.refunded",
          orderId: order2.id,
          buyOrder: order2.buyOrder,
          signatureValid: true,
          status: "PROCESSED",
          payloadJson: JSON.stringify({
            id: "evt_seed_002",
            type: "payment.refunded",
            buyOrder: order2.buyOrder,
            amountClp: total2,
          }),
          processedAt: new Date(Date.now() - 1000 * 60 * 180),
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
