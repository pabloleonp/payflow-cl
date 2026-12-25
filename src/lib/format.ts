export function formatClp(amount: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDateCl(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Santiago",
  }).format(d);
}

/**
 * Valida un RUT chileno con algoritmo Módulo 11.
 * Acepta formatos con o sin puntos/guión (ej: 18.452.910-K o 18452910k).
 */
export function validateChileanRut(rut: string): boolean {
  const cleaned = rut.replace(/[^0-9kK]/g, "").toUpperCase();
  if (cleaned.length < 8 || cleaned.length > 9) return false;

  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  if (!/^\d+$/.test(body)) return false;

  let sum = 0;
  let multiplier = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }

  const remainder = 11 - (sum % 11);
  const expectedDv =
    remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);

  return dv === expectedDv;
}

export function formatChileanRut(rut: string): string {
  const cleaned = rut.replace(/[^0-9kK]/g, "").toUpperCase();
  if (cleaned.length < 2) return rut;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${dv}`;
}

export const PAYMENT_TYPE_LABELS: Record<string, string> = {
  VD: "Venta Débito (Redcompra)",
  VN: "Venta Normal (Crédito sin cuotas)",
  VC: "Venta en Cuotas",
  SI: "3 Cuotas Sin Interés",
  S2: "2 Cuotas Sin Interés",
  NC: "N Cuotas Sin Interés",
  VP: "Venta Prepago",
};

export function getPaymentTypeLabel(code: string | null | undefined): string {
  if (!code) return "—";
  return PAYMENT_TYPE_LABELS[code] ?? code;
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; colorClass: string }
> = {
  CREATED: {
    label: "Creada",
    colorClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  PENDING_PAYMENT: {
    label: "Pendiente de pago",
    colorClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  AUTHORIZED: {
    label: "Autorizada",
    colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  FAILED: {
    label: "Rechazada",
    colorClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  ABORTED: {
    label: "Anulada por usuario",
    colorClass: "bg-orange-50 text-orange-700 border-orange-200",
  },
  EXPIRED: {
    label: "Expirada",
    colorClass: "bg-zinc-100 text-zinc-600 border-zinc-200",
  },
  PARTIALLY_REFUNDED: {
    label: "Reembolso parcial",
    colorClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  REFUNDED: {
    label: "Reembolsada",
    colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};
