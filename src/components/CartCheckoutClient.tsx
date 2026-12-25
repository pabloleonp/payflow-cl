"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  Plus,
  Minus,
  X,
  CreditCard,
  Wallet,
  KeyRound,
  RefreshCw,
  AlertCircle,
  Info,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { formatClp, validateChileanRut } from "@/lib/format";
import { getProductImage } from "@/lib/product-images";
import { useCart, type CartProduct } from "./CartProvider";

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `idem_${crypto.randomUUID().slice(0, 18)}`;
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function CartCheckoutClient({
  fallbackProducts,
}: {
  fallbackProducts: CartProduct[];
}) {
  const router = useRouter();
  const webpayFormRef = useRef<HTMLFormElement | null>(null);
  const { items, totals, updateQty, removeItem, seedIfEmpty, hydrated } =
    useCart();

  useEffect(() => {
    if (hydrated) {
      seedIfEmpty(fallbackProducts);
    }
  }, [hydrated, fallbackProducts, seedIfEmpty]);

  const [customerName, setCustomerName] = useState("Pablo León");
  const [customerEmail, setCustomerEmail] = useState("pablo@empresa.cl");
  const [customerRut, setCustomerRut] = useState("18.452.919-K");
  const [provider, setProvider] = useState<"WEBPAY_PLUS" | "MERCADOPAGO_SIM">(
    "WEBPAY_PLUS"
  );
  const [forceSimulated, setForceSimulated] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey()
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replayedNotice, setReplayedNotice] = useState<string | null>(null);

  const [pendingRedirect, setPendingRedirect] = useState<{
    url: string;
    token: string;
    buyOrder: string;
    orderId: string;
    mode: "SANDBOX" | "SIMULATED";
    fallbackReason?: string | null;
  } | null>(null);

  const rutValid =
    customerRut.trim() === "" || validateChileanRut(customerRut.trim());

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setReplayedNotice(null);

    if (items.length === 0) {
      setError("Agrega al menos un producto al carrito.");
      return;
    }
    if (!rutValid) {
      setError("El RUT ingresado no pasa la validación Módulo 11.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerRut,
          provider,
          forceSimulated,
          items: items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "No se pudo iniciar el pago.");
        return;
      }

      const replayed =
        response.headers.get("Idempotency-Replayed") === "true" ||
        data.idempotencyReplayed === true;

      if (replayed) {
        setReplayedNotice(
          `Idempotencia activa: se devolvió la orden ${data.order.buyOrder} sin duplicar el cobro.`
        );
      }

      setPendingRedirect({
        url: data.payment.url,
        token: data.payment.token,
        buyOrder: data.order.buyOrder,
        orderId: data.order.id,
        mode: data.payment.mode,
        fallbackReason: data.payment.fallbackReason,
      });
    } catch {
      setError("Error de red al comunicarse con el servidor.");
    } finally {
      setSubmitting(false);
    }
  }

  function submitToGateway() {
    if (!pendingRedirect) return;
    if (pendingRedirect.mode === "SIMULATED") {
      router.push(
        `/sandbox/webpay?token=${encodeURIComponent(pendingRedirect.token)}&orderId=${encodeURIComponent(pendingRedirect.orderId)}`
      );
      return;
    }
    webpayFormRef.current?.submit();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="rounded-sm bg-white p-6 shadow-[0_32px_90px_-30px_rgba(15,23,42,0.18)] sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Izquierda: Shopping Cart. */}
          <div className="lg:col-span-7">
            <h1 className="font-serif-display text-3xl font-bold text-[#1b2232]">
              Tu Carrito.
            </h1>

            {items.length === 0 ? (
              <div className="mt-8 rounded-xl border border-dashed border-slate-200 p-12 text-center">
                <p className="text-sm text-slate-500">
                  Tu carrito está vacío.
                </p>
                <Link
                  href="/shop"
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1b2232] px-6 py-2.5 text-xs font-semibold text-white"
                >
                  Explorar catálogo
                </Link>
              </div>
            ) : (
              <div className="mt-8">
                <div className="hidden grid-cols-12 border-b border-slate-100 pb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:grid">
                  <div className="col-span-6">Producto</div>
                  <div className="col-span-3 text-center">Cantidad</div>
                  <div className="col-span-3 text-right">Precio Total</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {items.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="grid grid-cols-1 items-center gap-4 py-5 sm:grid-cols-12"
                    >
                      <div className="flex items-center gap-4 sm:col-span-6">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#f4f3ef]">
                          <img
                            src={getProductImage(product.sku)}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#1b2232]">
                            {product.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {product.category} · {formatClp(product.priceClp)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-start sm:col-span-3 sm:justify-center">
                        <div className="inline-flex items-center gap-3 rounded-full border border-slate-200 px-3 py-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => updateQty(product.id, -1)}
                            className="text-slate-400 hover:text-slate-900"
                            aria-label="Restar"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-4 text-center font-semibold text-[#1b2232]">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(product.id, 1)}
                            className="text-slate-400 hover:text-slate-900"
                            aria-label="Sumar"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:col-span-3 sm:justify-end sm:gap-4">
                        <span className="text-sm font-semibold text-[#1b2232]">
                          {formatClp(product.priceClp * quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(product.id)}
                          className="text-slate-300 transition hover:text-rose-500"
                          aria-label="Eliminar producto"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Totales + Continue Shopping */}
            <div className="mt-8 flex flex-col-reverse items-start justify-between gap-6 border-t border-slate-100 pt-6 sm:flex-row sm:items-end">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-6 py-3 text-xs font-semibold text-[#1b2232] transition hover:border-slate-900"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Seguir comprando</span>
              </Link>

              <div className="w-full space-y-2 text-xs sm:w-64">
                <div className="flex justify-between text-slate-500">
                  <span>Neto:</span>
                  <span className="font-semibold text-[#1b2232]">
                    {formatClp(totals.subtotalClp)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>IVA (19%):</span>
                  <span className="font-semibold text-[#1b2232]">
                    {formatClp(totals.taxClp)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Envío:</span>
                  <span className="flex items-center gap-2">
                    <span className="text-slate-300 line-through">$5.990</span>
                    <span className="font-semibold text-[#1b2232]">$0</span>
                  </span>
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-sm font-bold text-[#1b2232]">
                    Total:
                  </span>
                  <span className="font-serif-display text-2xl font-bold text-[#1b2232]">
                    {formatClp(totals.totalClp)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Derecha: Floating Dark "Payment Info." Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl bg-gradient-to-b from-[#232b3e] to-[#171e2d] p-7 text-white shadow-[0_30px_65px_-18px_rgba(15,23,42,0.55)] sm:p-8">
              <h2 className="font-serif-display text-2xl font-bold text-white">
                Datos de Pago.
              </h2>

              <form onSubmit={handleCheckout} className="mt-6 space-y-5">
                <div>
                  <p className="mb-2.5 text-[11px] font-medium text-slate-400">
                    Método de Pago:
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setProvider("WEBPAY_PLUS")}
                      className={`flex items-center justify-center gap-2 rounded-full border px-3 py-2.5 text-xs font-semibold transition ${
                        provider === "WEBPAY_PLUS"
                          ? "border-white bg-white/10 text-white"
                          : "border-white/15 text-slate-400 hover:border-white/30 hover:text-white"
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Webpay Plus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvider("MERCADOPAGO_SIM")}
                      className={`flex items-center justify-center gap-2 rounded-full border px-3 py-2.5 text-xs font-semibold transition ${
                        provider === "MERCADOPAGO_SIM"
                          ? "border-white bg-white/10 text-white"
                          : "border-white/15 text-slate-400 hover:border-white/30 hover:text-white"
                      }`}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Mercado Pago</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      Nombre completo:
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="mt-1 w-full border-b border-white/15 bg-transparent pb-2 text-sm text-white outline-none focus:border-[#4285f4]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] text-slate-400">
                        Correo electrónico:
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="mt-1 w-full border-b border-white/15 bg-transparent pb-2 text-xs text-white outline-none focus:border-[#4285f4]"
                      />
                    </div>
                    <div>
                      <label className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>RUT Chileno:</span>
                        {customerRut && (
                          <span
                            className={
                              rutValid ? "text-emerald-400" : "text-rose-400"
                            }
                          >
                            {rutValid ? "Válido" : "Inválido"}
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={customerRut}
                        onChange={(e) => setCustomerRut(e.target.value)}
                        placeholder="18.452.919-K"
                        className="mt-1 w-full border-b border-white/15 bg-transparent pb-2 font-mono text-xs text-white outline-none focus:border-[#4285f4]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <KeyRound className="h-3 w-3 text-[#4285f4]" />
                        <span>Idempotency-Key:</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIdempotencyKey(generateIdempotencyKey());
                          setPendingRedirect(null);
                          setReplayedNotice(null);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#60a5fa] hover:text-white"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        <span>Rotar</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={idempotencyKey}
                      onChange={(e) => setIdempotencyKey(e.target.value)}
                      className="mt-1 w-full border-b border-white/15 bg-transparent pb-2 font-mono text-[11px] text-slate-200 outline-none focus:border-[#4285f4]"
                    />
                  </div>

                  {provider === "WEBPAY_PLUS" && (
                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={forceSimulated}
                        onChange={(e) => setForceSimulated(e.target.checked)}
                        className="rounded border-white/20 bg-transparent accent-[#4285f4]"
                      />
                      <span>
                        Usar simulador local (en vez de sandbox externo)
                      </span>
                    </label>
                  )}
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {replayedNotice && (
                  <div className="flex items-start gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 p-3 text-xs text-sky-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{replayedNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || items.length === 0}
                  className="mt-2 w-full rounded-full bg-[#4285f4] py-3.5 text-sm font-semibold text-white shadow-[0_14px_30px_-8px_rgba(66,133,244,0.65)] transition hover:bg-[#3374e6] disabled:opacity-50"
                >
                  {submitting ? "Creando transacción..." : "Pagar ahora."}
                </button>
              </form>

              {pendingRedirect && (
                <div className="mt-5 space-y-3 rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-4">
                  <div className="flex items-start gap-2 text-xs text-emerald-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div className="min-w-0">
                      <p className="font-semibold">
                        Orden {pendingRedirect.buyOrder} lista
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-emerald-200/80">
                        token_ws: {pendingRedirect.token}
                      </p>
                    </div>
                  </div>

                  <form
                    ref={webpayFormRef}
                    action={pendingRedirect.url}
                    method="POST"
                    className="hidden"
                  >
                    <input
                      type="hidden"
                      name="token_ws"
                      value={pendingRedirect.token}
                    />
                  </form>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={submitToGateway}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#1b2232] transition hover:bg-slate-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>
                        {pendingRedirect.mode === "SANDBOX"
                          ? "Ir a Webpay Plus"
                          : "Abrir Simulador"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(`/orders/${pendingRedirect.orderId}`)
                      }
                      className="rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Auditar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
