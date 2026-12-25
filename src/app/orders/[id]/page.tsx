import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrderDetail } from "@/lib/orders";
import {
  formatClp,
  formatDateCl,
  getPaymentTypeLabel,
  ORDER_STATUS_META,
} from "@/lib/format";
import { RefundBox } from "@/components/RefundBox";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Receipt,
  GitCommitHorizontal,
  AlertTriangle,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ outcome?: string }>;
}) {
  const { id } = await params;
  const { outcome } = await searchParams;

  const order = await getOrderDetail(id);
  if (!order) {
    notFound();
  }

  const statusMeta = ORDER_STATUS_META[order.status] ?? {
    label: order.status,
    colorClass: "bg-slate-100 text-slate-700 border-slate-200",
  };
  const latestTx = order.transactions[0];
  const remainingClp = order.totalClp - order.refundedClp;
  const canRefund =
    (order.status === "AUTHORIZED" || order.status === "PARTIALLY_REFUNDED") &&
    remainingClp > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-5 py-8">
      <div className="flex items-center justify-between">
        <Link
          href="/ops"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a Consola Ops</span>
        </Link>
        <Link
          href="/"
          className="text-xs font-semibold text-indigo-600 hover:underline"
        >
          Crear nueva orden
        </Link>
      </div>

      {/* Banner de resultado de callback */}
      {outcome && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 text-xs ${
            outcome === "AUTHORIZED"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : outcome === "ALREADY_PROCESSED"
                ? "border-indigo-200 bg-indigo-50 text-indigo-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {outcome === "AUTHORIZED" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className="font-semibold">
              {outcome === "AUTHORIZED" && "Pago autorizado correctamente"}
              {outcome === "FAILED" && "Pago rechazado por la pasarela"}
              {outcome === "ABORTED" && "Pago anulado por el tarjetahabiente"}
              {outcome === "EXPIRED" && "Transacción expirada por timeout"}
              {outcome === "ALREADY_PROCESSED" &&
                "Callback idempotente: esta orden ya había sido procesada (sin doble commit)"}
            </p>
            <p className="mt-0.5 opacity-80">
              Orden {order.buyOrder} · Estado actual: {statusMeta.label}
            </p>
          </div>
        </div>
      )}

      {/* Encabezado y Comprobante */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="space-y-6 md:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">Orden de Compra</p>
                <h1 className="font-mono text-xl font-bold text-slate-900">
                  {order.buyOrder}
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  Creada el {formatDateCl(order.createdAt)} · Versión optimista
                  v{order.version}
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.colorClass}`}
              >
                {statusMeta.label}
              </span>
            </div>

            {/* Cliente */}
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500">Cliente</span>
                <p className="font-semibold text-slate-900">
                  {order.customerName}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Correo</span>
                <p className="font-medium text-slate-900">
                  {order.customerEmail}
                </p>
              </div>
              {order.customerRut && (
                <div>
                  <span className="text-slate-500">RUT</span>
                  <p className="font-mono font-medium text-slate-900">
                    {order.customerRut}
                  </p>
                </div>
              )}
              <div>
                <span className="text-slate-500">Pasarela</span>
                <p className="font-medium text-slate-900">{order.provider}</p>
              </div>
            </div>

            {/* Ítems */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Receipt className="h-3.5 w-3.5" />
                <span>Detalle de productos</span>
              </h2>
              <div className="divide-y divide-slate-100 text-xs">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.sku} · {item.quantity} ×{" "}
                        {formatClp(item.unitPriceClp)}
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {formatClp(item.lineTotalClp)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-1 rounded-xl bg-slate-50 p-3.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Neto</span>
                  <span>{formatClp(order.subtotalClp)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IVA (19%)</span>
                  <span>{formatClp(order.taxClp)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                  <span>Total</span>
                  <span>{formatClp(order.totalClp)}</span>
                </div>
                {order.refundedClp > 0 && (
                  <div className="flex justify-between text-indigo-700">
                    <span>Reembolsado</span>
                    <span>-{formatClp(order.refundedClp)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {canRefund && (
            <RefundBox orderId={order.id} remainingClp={remainingClp} />
          )}
        </div>

        {/* Columna derecha: Voucher Transbank + Timeline */}
        <div className="space-y-6 md:col-span-5">
          {latestTx && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Voucher de Transacción
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Modo</dt>
                  <dd className="font-semibold text-slate-900">
                    {latestTx.mode}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Código Autorización</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {latestTx.authorizationCode ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tipo de Pago</dt>
                  <dd className="font-medium text-slate-900">
                    {getPaymentTypeLabel(latestTx.paymentTypeCode)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tarjeta</dt>
                  <dd className="font-mono text-slate-900">
                    {latestTx.cardLast4 ? `**** ${latestTx.cardLast4}` : "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Response Code / VCI</dt>
                  <dd className="font-mono text-slate-900">
                    {latestTx.responseCode ?? "—"} / {latestTx.vci ?? "—"}
                  </dd>
                </div>
                <div className="border-t border-slate-100 pt-2">
                  <dt className="text-slate-500">Token</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-700">
                    {latestTx.externalToken ?? "—"}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* Timeline de Máquina de Estados */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <GitCommitHorizontal className="h-4 w-4 text-slate-600" />
              <span>Auditoría de Máquina de Estados</span>
            </h2>
            <ol className="space-y-4 border-l-2 border-slate-200 pl-4">
              {order.events.map((ev) => (
                <li key={ev.id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-slate-900 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ev.fromStatus && (
                      <>
                        <span className="font-mono text-[11px] text-slate-500">
                          {ev.fromStatus}
                        </span>
                        <span className="text-slate-400">→</span>
                      </>
                    )}
                    <span className="font-mono text-[11px] font-bold text-slate-900">
                      {ev.toStatus}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {ev.actor}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{ev.reason}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatDateCl(ev.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
