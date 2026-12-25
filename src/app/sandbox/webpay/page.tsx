import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatClp } from "@/lib/format";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Ban,
  Clock,
  ArrowLeft,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function WebpaySandboxPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; orderId?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-slate-900">
          Falta el parámetro <code>token</code> de la transacción.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a la tienda
        </Link>
      </div>
    );
  }

  const tx = await prisma.paymentTransaction.findUnique({
    where: { externalToken: token },
    include: { order: { include: { items: true } } },
  });

  if (!tx) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-slate-900">
          Transacción no encontrada para el token ingresado.
        </p>
        <Link
          href="/ops"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
        >
          Ir a Consola Ops
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 px-5 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Simulador Local Webpay Plus / Pasarela
              </h1>
              <p className="text-xs text-slate-500">
                Prueba los 4 flujos reales de retorno de Transbank
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
            {tx.order.status}
          </span>
        </div>

        <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Orden de Compra (buy_order)</span>
            <span className="font-mono font-semibold text-slate-900">
              {tx.order.buyOrder}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Cliente</span>
            <span className="font-medium text-slate-900">
              {tx.order.customerName}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Token</span>
            <span className="font-mono text-[11px] text-slate-700">
              {token.slice(0, 24)}...
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
            <span>Monto Total</span>
            <span>{formatClp(tx.amountClp)}</span>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Elige el resultado a simular
          </p>

          {/* 1. Aprobado */}
          <form action="/api/payments/webpay/return" method="POST">
            <input type="hidden" name="token_ws" value={token} />
            <input type="hidden" name="sim_outcome" value="AUTHORIZED" />
            <input type="hidden" name="sim_card" value="6623" />
            <input type="hidden" name="sim_type" value="VN" />
            <button
              type="submit"
              className="flex w-full items-center justify-between rounded-xl bg-emerald-600 px-4 py-3 text-left text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                1. Aprobar pago (Crédito **** 6623 · response_code=0)
              </span>
              <span className="font-mono text-[11px] opacity-90">
                POST token_ws
              </span>
            </button>
          </form>

          {/* 2. Rechazado */}
          <form action="/api/payments/webpay/return" method="POST">
            <input type="hidden" name="token_ws" value={token} />
            <input type="hidden" name="sim_outcome" value="REJECTED" />
            <input type="hidden" name="sim_card" value="9912" />
            <button
              type="submit"
              className="flex w-full items-center justify-between rounded-xl bg-rose-600 px-4 py-3 text-left text-xs font-semibold text-white transition hover:bg-rose-700"
            >
              <span className="flex items-center gap-2">
                <XCircle className="h-4 w-4" />
                2. Rechazar pago (Fondos insuficientes · response_code=-1)
              </span>
              <span className="font-mono text-[11px] opacity-90">
                POST token_ws
              </span>
            </button>
          </form>

          {/* 3. Anulado por usuario (TBK_TOKEN) */}
          <form action="/api/payments/webpay/return" method="POST">
            <input type="hidden" name="TBK_TOKEN" value={token} />
            <input
              type="hidden"
              name="TBK_ORDEN_COMPRA"
              value={tx.order.buyOrder}
            />
            <input
              type="hidden"
              name="TBK_ID_SESION"
              value={tx.order.sessionId}
            />
            <button
              type="submit"
              className="flex w-full items-center justify-between rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-left text-xs font-semibold text-orange-900 transition hover:bg-orange-100"
            >
              <span className="flex items-center gap-2">
                <Ban className="h-4 w-4 text-orange-600" />
                3. Anular compra en formulario (usuario cancela)
              </span>
              <span className="font-mono text-[11px] text-orange-700">
                POST TBK_TOKEN
              </span>
            </button>
          </form>

          {/* 4. Timeout (TBK_ORDEN_COMPRA sin tokens) */}
          <form action="/api/payments/webpay/return" method="POST">
            <input
              type="hidden"
              name="TBK_ORDEN_COMPRA"
              value={tx.order.buyOrder}
            />
            <input
              type="hidden"
              name="TBK_ID_SESION"
              value={tx.order.sessionId}
            />
            <button
              type="submit"
              className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-left text-xs font-semibold text-slate-800 transition hover:bg-slate-200"
            >
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-600" />
                4. Simular timeout de formulario (sin token_ws)
              </span>
              <span className="font-mono text-[11px] text-slate-600">
                TBK_ORDEN_COMPRA
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
