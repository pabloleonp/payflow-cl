# PayFlow CL — Integración de Pagos en Chile (Transbank Webpay Plus v1.2)

Plataforma full-stack de **e-commerce y operaciones de pago para Chile** construida con **Next.js 15, TypeScript, Prisma y Tailwind CSS**, diseñada para demostrar ingeniería transaccional real: integración directa con **Transbank Webpay Plus REST API v1.2**, **idempotencia estricta (`Idempotency-Key`)**, **máquina de estados con control de concurrencia optimista**, **webhooks firmados con HMAC-SHA256** y **reembolsos totales/parciales**.

## Características principales

- **Transbank Webpay Plus REST API v1.2 (Sandbox oficial):**
  - Creación de transacción (`POST /rswebpaytransaction/api/webpay/v1.2/transactions`), redirección por formulario POST con `token_ws`, confirmación (`PUT .../transactions/{token}`) y anulación/reversa (`POST .../refunds`).
  - Manejo idempotente de los **4 escenarios reales de retorno** de Webpay: flujo normal (`token_ws`), anulación del usuario (`TBK_TOKEN`), timeout (`TBK_ORDEN_COMPRA` sin tokens) y error de flujo (ambos tokens).
  - Fallback automático o manual a un **Simulador Local Webpay** para pruebas offline o demos instantáneas.
- **Idempotencia estilo Stripe / IETF (`Idempotency-Key`):**
  - Hash determinístico SHA-256 del payload en `IdempotencyRecord` con TTL de 24h.
  - Misma clave + mismo payload devuelve la respuesta original con header `Idempotency-Replayed: true`.
  - Misma clave + payload distinto responde `409 Conflict` (`IDEMPOTENCY_KEY_MISMATCH`).
- **Máquina de Estados de Órdenes + Auditoría:**
  - Transiciones estrictas (`CREATED → PENDING_PAYMENT → AUTHORIZED → PARTIALLY_REFUNDED → REFUNDED`, más terminales `FAILED`, `ABORTED`, `EXPIRED`).
  - Control de concurrencia optimista (`Order.version`) y bitácora inmutable `OrderEvent`.
- **Webhooks Firmados (HMAC-SHA256):**
  - Verificación en tiempo constante (`crypto.timingSafeEqual`) y ventana anti-replay de 5 minutos (`x-payflow-signature: t=<unix>,v1=<hex>`).
  - Deduplicación por `eventId` (`DUPLICATE`) y protección contra eventos fuera de orden (`IGNORED_STATE`).
- **Dominio Chileno:**
  - Montos enteros en **CLP** con desglose de **IVA 19% incluido**.
  - Validación de **RUT chileno (Módulo 11)** y `buy_order` acotado a ≤ 26 caracteres (requisito oficial de Transbank).

## Stack Técnico

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Estilos:** Tailwind CSS 4 + Lucide Icons
- **Base de Datos / ORM:** Prisma 6 + SQLite (migrable a PostgreSQL cambiando `provider` y `DATABASE_URL`)
- **Validación:** Zod
- **Tests:** Vitest (unitarios + integración contra Prisma)

## Inicio rápido

```bash
# 1. Instalar dependencias
npm install

# 2. Copiar variables de entorno (ya incluye credenciales públicas oficiales del sandbox de Transbank)
cp .env.example .env

# 3. Generar cliente Prisma, crear base de datos y cargar catálogo + órdenes de ejemplo
npm run db:setup

# 4. Iniciar servidor de desarrollo (puerto 3001)
npm run dev
```

Abre `http://localhost:3001` para la tienda y `http://localhost:3001/ops` para la Consola de Operaciones.

## Scripts disponibles

- `npm run dev` — Servidor de desarrollo en `http://localhost:3001`
- `npm run typecheck` — Verificación de tipos TypeScript (`tsc --noEmit`)
- `npm run test` — Ejecuta la suite de tests unitarios y de integración (Vitest)
- `npm run build` — Build de producción Next.js
- `npm run db:setup` — Genera Prisma Client, aplica esquema y ejecuta el seed

## Endpoints principales

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/products` | Lista el catálogo activo en CLP |
| `GET` | `/api/orders` | Lista órdenes con transacciones, eventos y KPIs |
| `POST` | `/api/orders` | Crea orden e inicia transacción Webpay/Simulador (soporta `Idempotency-Key`) |
| `GET` | `/api/orders/:id` | Detalle de orden, voucher y timeline de estados |
| `POST` | `/api/orders/:id/refund` | Reembolso total o parcial idempotente |
| `GET/POST` | `/api/payments/webpay/return` | Callback oficial de retorno de Transbank Webpay Plus |
| `GET/POST` | `/api/webhooks/payments` | Receptor de webhooks firmados HMAC-SHA256 + log |
| `POST` | `/api/webhooks/simulate` | Simulador de webhooks firmados/alterados para la Consola Ops |
| `GET` | `/api/idempotency` | Registro de llaves de idempotencia |
| `GET` | `/api/health` | Health check de servicio y base de datos |
