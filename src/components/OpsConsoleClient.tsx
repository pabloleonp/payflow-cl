"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Webhook,
  KeyRound,
  Send,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  Copy,
} from "lucide-react";
import { formatClp, formatDateCl, ORDER_STATUS_META } from "@/lib/format";

interface OrderSummary {
  id: string;
  buyOrder: string;
  customerName: string;
  customerEmail: string;
  status: string;
  provider: string;
  totalClp: number;
  refundedClp: number;
  version: number;
  createdAt: string;
  transactions: Array<{
    mode: string;
    authorizationCode: string | null;
    cardLast4: string | null;
  }>;
  events: Array<{ id: string }>;
}

interface WebhookLog {
  id: string;
  eventId: string;
  provider: string;
  eventType: string;
  buyOrder: string | null;
  signatureValid: boolean;
  status: string;
  errorMessage: string | null;
  receivedAt: string;
}

interface IdempotencyLog {
  id: string;
  key: string;
  method: string;
  path: string;
  requestHash: string;
  status: string;
  statusCode: number | null;
  createdAt: string;
}

export function OpsConsoleClient({
  initialOrders,
  initialWebhooks,
  initialIdempotency,
}: {
  initialOrders: OrderSummary[];
  initialWebhooks: WebhookLog[];
  initialIdempotency: IdempotencyLog[];
}) {
  const [tab, setTab] = useState<"orders" | "webhooks" | "idempotency">(
    "orders"
  );
  const [orders, setOrders] = useState<OrderSummary[]>(initialOrders);
  const [webhooks, setWebhooks] = useState<WebhookLog[]>(initialWebhooks);
  const [idempotency, setIdempotency] =
    useState<IdempotencyLog[]>(initialIdempotency);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);

  // Estado del simulador de webhooks
  const [selectedBuyOrder, setSelectedBuyOrder] = useState(
    initialOrders[0]?.buyOrder ?? ""
  );
  const [eventType, setEventType] = useState<
    | "payment.authorized"
    | "payment.rejected"
    | "payment.aborted"
    | "payment.refunded"
  >("payment.authorized");
  const [customEventId, setCustomEventId] = useState("");
  const [tamperSignature, setTamperSignature] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [lastDispatchResult, setLastDispatchResult] = useState<{
    dispatchedEventId: string;
    result: { httpStatus: number; status: string; message?: string };
  } | null>(null);

  async function refreshAll() {
    setRefreshing(true);
    try {
      const [ordRes, whRes, idemRes] = await Promise.all([
        fetch("/api/orders"),
        fetch("/api/webhooks/payments"),
        fetch("/api/idempotency"),
      ]);
      const [ordData, whData, idemData] = await Promise.all([
        ordRes.json(),
        whRes.json(),
        idemRes.json(),
      ]);
      if (ordData.orders) setOrders(ordData.orders);
      if (whData.events) setWebhooks(whData.events);
      if (idemData.records) setIdempotency(idemData.records);
    } finally {
      setRefreshing(false);
    }
  }

  async function dispatchWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBuyOrder) return;
    setDispatching(true);
    try {
      const res = await fetch("/api/webhooks/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyOrder: selectedBuyOrder,
          type: eventType,
          eventId: customEventId.trim() || undefined,
          tamperSignature,
        }),
      });
      const data = await res.json();
      setLastDispatchResult(data);
      if (data.dispatchedEventId && !customEventId) {
        setCustomEventId(data.dispatchedEventId);
      }
      await refreshAll();
    } finally {
      setDispatching(false);
    }
  }

  const filteredOrders =
    statusFilter === "ALL"
      ? orders
      : orders.filter((o) => o.status === statusFilter);

  const authorizedVolume = orders
    .filter(
      (o) => o.status === "AUTHORIZED" || o.status === "PARTIALLY_REFUNDED"
    )
    .reduce((sum, o) => sum + (o.totalClp - o.refundedClp), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Consola de Operaciones de Pago
          </h1>
          <p className="text-sm text-slate-600">
            Monitorea órdenes, audita transiciones de estado, dispara webhooks
            firmados HMAC-SHA256 y verifica llaves de idempotencia.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Volumen Neto Autorizado</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {formatClp(authorizedVolume)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Órdenes Registradas</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {orders.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Webhooks Auditados</p>
          <p className="mt-1 text-xl font-bold text-indigo-700">
            {webhooks.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Claves Idempotencia</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {idempotency.length}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "orders"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Órdenes ({orders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("webhooks")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "webhooks"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          <Webhook className="h-3.5 w-3.5" />
          <span>Webhooks HMAC ({webhooks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("idempotency")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "idempotency"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>Idempotencia ({idempotency.length})</span>
        </button>
      </div>

      {/* TAB 1: Órdenes */}
      {tab === "orders" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              "ALL",
              "PENDING_PAYMENT",
              "AUTHORIZED",
              "FAILED",
              "ABORTED",
              "PARTIALLY_REFUNDED",
              "REFUNDED",
            ].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  statusFilter === st
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {st === "ALL"
                  ? "Todos"
                  : (ORDER_STATUS_META[st]?.label ?? st)}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Buy Order</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Pasarela</th>
                  <th className="px-4 py-3 text-right">Total CLP</th>
                  <th className="px-4 py-3">Eventos</th>
                  <th className="px-4 py-3 text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const meta = ORDER_STATUS_META[order.status] ?? {
                    label: order.status,
                    colorClass: "bg-slate-100 text-slate-700 border-slate-200",
                  };
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {order.buyOrder}
                        <div className="font-sans text-[11px] font-normal text-slate-400">
                          {formatDateCl(order.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {order.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {order.customerEmail}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.colorClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {order.provider}
                        {order.transactions[0]?.authorizationCode && (
                          <div className="font-mono text-[10px] text-slate-400">
                            Auth: {order.transactions[0].authorizationCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatClp(order.totalClp)}
                        {order.refundedClp > 0 && (
                          <div className="text-[10px] font-normal text-indigo-600">
                            Reemb: -{formatClp(order.refundedClp)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {order.events.length} · v{order.version}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/orders/${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <span>Auditar</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Simulador & Log de Webhooks */}
      {tab === "webhooks" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={dispatchWebhook}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Simulador de Webhooks Firmados (HMAC-SHA256)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Dispara un evento real contra el pipeline de verificación,
                deduplicación y máquina de estados.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Orden destino (buyOrder)
              </label>
              <select
                value={selectedBuyOrder}
                onChange={(e) => setSelectedBuyOrder(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.buyOrder}>
                    {o.buyOrder} — {o.status} ({formatClp(o.totalClp)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tipo de evento
              </label>
              <select
                value={eventType}
                onChange={(e) =>
                  setEventType(
                    e.target.value as
                      | "payment.authorized"
                      | "payment.rejected"
                      | "payment.aborted"
                      | "payment.refunded"
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="payment.authorized">payment.authorized</option>
                <option value="payment.rejected">payment.rejected</option>
                <option value="payment.aborted">payment.aborted</option>
                <option value="payment.refunded">payment.refunded</option>
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Event ID (deja igual para probar deduplicación)
                </label>
                <button
                  type="button"
                  onClick={() => setCustomEventId("")}
                  className="text-[11px] font-medium text-indigo-600 hover:underline"
                >
                  Generar nuevo
                </button>
              </div>
              <input
                type="text"
                value={customEventId}
                onChange={(e) => setCustomEventId(e.target.value)}
                placeholder="Vacío = automático (se conserva para reenviar)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={tamperSignature}
                onChange={(e) => setTamperSignature(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Alterar firma HMAC-SHA256 (probar rechazo HTTP 401)</span>
            </label>

            <button
              type="submit"
              disabled={dispatching || !selectedBuyOrder}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {dispatching ? "Enviando..." : "Firmar y Enviar Webhook"}
              </span>
            </button>

            {lastDispatchResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>
                    HTTP {lastDispatchResult.result.httpStatus} ·{" "}
                    {lastDispatchResult.result.status}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {lastDispatchResult.dispatchedEventId}
                  </span>
                </div>
                {lastDispatchResult.result.message && (
                  <p className="mt-1 text-slate-600">
                    {lastDispatchResult.result.message}
                  </p>
                )}
              </div>
            )}
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Event ID</th>
                  <th className="px-4 py-3">Tipo / Orden</th>
                  <th className="px-4 py-3">Firma</th>
                  <th className="px-4 py-3">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {webhooks.map((wh) => (
                  <tr key={wh.id}>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-800">
                      <button
                        type="button"
                        onClick={() => setCustomEventId(wh.eventId)}
                        title="Copiar al simulador para probar duplicado"
                        className="inline-flex items-center gap-1 hover:text-indigo-600"
                      >
                        <span>{wh.eventId}</span>
                        <Copy className="h-3 w-3 opacity-50" />
                      </button>
                      <div className="font-sans text-[10px] text-slate-400">
                        {formatDateCl(wh.receivedAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {wh.eventType}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {wh.buyOrder ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {wh.signatureValid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Válida
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <ShieldAlert className="h-3.5 w-3.5" /> Inválida
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        {wh.status}
                      </span>
                      {wh.errorMessage && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {wh.errorMessage}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Idempotencia */}
      {tab === "idempotency" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Idempotency-Key</th>
                <th className="px-4 py-3">Endpoint</th>
                <th className="px-4 py-3">SHA-256 Request Hash</th>
                <th className="px-4 py-3">Estado / HTTP</th>
                <th className="px-4 py-3">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {idempotency.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Aún no se han registrado llaves de idempotencia. Crea una
                    orden desde el checkout para verlas aquí.
                  </td>
                </tr>
              ) : (
                idempotency.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-900">
                      {rec.key}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {rec.method} {rec.path}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {rec.requestHash.slice(0, 16)}…
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                        {rec.status} ({rec.statusCode ?? "—"})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDateCl(rec.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
