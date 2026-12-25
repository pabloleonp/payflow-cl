"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  ShoppingCart,
  Activity,
  ChevronLeft,
  ChevronRight,
  Store,
  ShieldCheck,
  ArrowRight,
  Check,
} from "lucide-react";
import { formatClp } from "@/lib/format";
import { getProductImage } from "@/lib/product-images";
import { useCart, type CartProduct } from "./CartProvider";

const HERO_SLIDES: Record<string, { eyebrow: string; title: string }> = {
  "CL-KBD-001": { eyebrow: "Para devs y diseñadores", title: "Setup Pro." },
  "CL-MON-002": { eyebrow: "Precisión 4K USB-C", title: "UltraSharp 27." },
  "CL-AUD-003": { eyebrow: "Silencio absoluto", title: "Sony XM5." },
  "CL-MOU-004": { eyebrow: "Ergonomía de estudio", title: "MX Master 3S." },
  "CL-DOC-005": { eyebrow: "18 puertos Thunderbolt", title: "CalDigit TS4." },
  "CL-SUB-006": { eyebrow: "Licencia anual Chile", title: "DevTools Pro." },
};

export function LandingHeroClient({ products }: { products: CartProduct[] }) {
  const router = useRouter();
  const { cartCount, addToCart, seedIfEmpty, hydrated } = useCart();

  const [heroIndex, setHeroIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (hydrated) {
      seedIfEmpty(products);
    }
  }, [hydrated, products, seedIfEmpty]);

  const featured = products[heroIndex] ?? products[0];
  const meta = featured
    ? (HERO_SLIDES[featured.sku] ?? {
        eyebrow: featured.category,
        title: `${featured.name.split(" ").slice(0, 2).join(" ")}.`,
      })
    : { eyebrow: "Para equipos en Chile", title: "Setup Pro." };

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  }

  function handleAddFeatured() {
    if (!featured) return;
    addToCart(featured);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  }

  return (
    <section className="relative min-h-screen w-full overflow-hidden bg-white">
      <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-12">
        {/* Barra lateral azul pizarra oscuro (#2b3446) de borde a borde */}
        <aside className="relative flex flex-row items-center justify-between bg-[#2b3446] px-8 py-6 text-white lg:col-span-3 lg:flex-col lg:items-start lg:px-12 lg:py-10">
            <Link href="/" className="flex items-baseline gap-1">
              <span className="text-xs font-medium text-white/40">#</span>
              <span className="font-serif-display text-lg font-bold tracking-wide text-white">
                PAYFLOW.
              </span>
            </Link>

            <div className="hidden flex-col gap-3 lg:flex">
              <Link
                href="/shop"
                title="Catálogo"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              >
                <Store className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/cart"
                title="Carrito y Checkout"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/ops"
                title="Consola de Operaciones"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              >
                <Activity className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex items-center gap-2 text-xs tracking-wide">
              <span className="font-semibold text-white">CL</span>
              <span className="text-white/30">/</span>
              <span className="text-white/50">CLP</span>
            </div>
          </aside>

          {/* Lienzo blanco principal de borde a borde */}
          <div className="relative flex flex-col justify-between bg-white px-6 py-6 sm:px-12 lg:col-span-9 lg:px-16 lg:py-10">
            {/* Barra superior: Search pill + Catálogo + Cart + Ops */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <form
                onSubmit={handleSearch}
                className="relative w-full max-w-xs sm:ml-10"
              >
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar productos..."
                  className="w-full rounded-full bg-[#f5f5f5] py-2.5 pl-5 pr-10 text-xs text-slate-700 placeholder:text-slate-400 outline-none transition focus:ring-2 focus:ring-slate-900/10"
                />
                <button
                  type="submit"
                  aria-label="Buscar en catálogo"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>

              <div className="flex items-center gap-5">
                <Link
                  href="/shop"
                  className="text-xs font-semibold text-slate-600 transition hover:text-slate-900"
                >
                  Catálogo
                </Link>
                <Link
                  href="/cart"
                  className="relative inline-flex items-center gap-1.5 text-slate-800 transition hover:text-[#f05033]"
                  aria-label="Ir al carrito"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span className="text-xs font-semibold">{cartCount}</span>
                </Link>
                <Link
                  href="/ops"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>Operaciones</span>
                </Link>
              </div>
            </div>

            {/* Centro editorial: Imagen solapando borde + Copy serif + Botón coral */}
            <div className="my-10 grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="relative lg:col-span-6 lg:-ml-44">
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#eceae5] shadow-[0_28px_70px_-25px_rgba(15,23,42,0.28)]">
                  <img
                    src={
                      heroIndex === 0
                        ? "/images/hero-setup.jpg"
                        : getProductImage(featured?.sku ?? "")
                    }
                    alt={featured?.name ?? "Setup de estudio"}
                    className="h-full w-full object-cover transition-all duration-500"
                  />
                </div>
              </div>

              <div className="space-y-6 lg:col-span-6 lg:pl-8">
                <p className="text-sm font-medium tracking-wide text-slate-400">
                  {meta.eyebrow}
                </p>
                <h1 className="font-serif-display text-5xl font-bold leading-[1.06] tracking-tight text-[#1b2232] sm:text-6xl">
                  {meta.title}
                </h1>
                <div className="h-0.5 w-7 bg-[#f05033]" />
                <p className="max-w-md text-sm leading-relaxed text-slate-500">
                  {featured?.description}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href="/shop"
                    className="inline-flex items-center gap-2 rounded-full bg-[#f05033] px-7 py-3.5 text-xs font-semibold text-white shadow-[0_14px_30px_-8px_rgba(240,80,51,0.6)] transition hover:bg-[#dc4226]"
                  >
                    <span>Explorar tienda.</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>

                  <button
                    type="button"
                    onClick={handleAddFeatured}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-5 py-3.5 text-xs font-semibold text-[#1b2232] transition hover:border-[#1b2232]"
                  >
                    {justAdded ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Agregado</span>
                      </>
                    ) : (
                      <span>+ {formatClp(featured?.priceClp ?? 0)}</span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Footer del Hero: < Prev  Next >  01 / 06 */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-5 text-xs">
              <div className="flex items-center gap-8">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setHeroIndex(
                        (i) => (i - 1 + products.length) % products.length
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-slate-400 transition hover:text-slate-900"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroIndex((i) => (i + 1) % products.length)
                    }
                    className="inline-flex items-center gap-1 font-semibold text-slate-900 transition hover:text-[#f05033]"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-baseline gap-1 font-serif-display">
                  <span className="text-xl font-bold text-[#1b2232]">
                    {String(heroIndex + 1).padStart(2, "0")}
                  </span>
                  <span className="text-xs text-slate-400">
                    / {String(products.length).padStart(2, "0")}
                  </span>
                </div>
              </div>

              <div className="hidden items-center gap-2 text-[11px] text-slate-400 sm:flex">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Transbank Webpay Plus v1.2 · Sandbox</span>
              </div>
            </div>
          </div>
        </div>
    </section>
  );
}
