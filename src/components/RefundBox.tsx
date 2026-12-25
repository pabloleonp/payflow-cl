"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, AlertCircle, CheckCircle2 } from "lucide-react";
import { formatClp } from "@/lib/format";

export function RefundBox({
  orderId,
  remainingClp,
}: {
  orderId: string;
  remainingClp: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(remainingClp));
  const [reason, setReason] = useState("Solicitud de cliente");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const amountClp = Number(amount);
    if (!Number.isInteger(amountClp) || amountClp <= 0 || amountClp > remainingClp) {
      setError(`Ingresa un monto entero entre $1 y ${formatClp(remainingClp)}.`);
      return;
    }

    setLoading(true);
    try {
      const idemKey = `refund_${orderId}_${Date.now()}`;
      const res = await fetch(`/api/orders/${orderId}/refund`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({ amountClp, reason }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo ejecutar el reembolso.");
        return;
      }

      setSuccess(`Reembolso por ${formatClp(amountClp)} procesado correctamente.`);
      router.refresh();
    } catch {
      setError("Error de red al ejecutar el reembolso.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleRefund}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <RotateCcw className="h-4 w-4 text-indigo-600" />
          <span>Reembolso / Anulación</span>
        </h3>
        <span className="text-xs text-slate-500">
          Disponible: <strong>{formatClp(remainingClp)}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Monto a reembolsar (CLP)
          </label>
          <input
            type="number"
            min={1}
            max={remainingClp}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Motivo
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-slate-900"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>{loading ? "Procesando..." : "Ejecutar reembolso idempotente"}</span>
      </button>
    </form>
  );
}
