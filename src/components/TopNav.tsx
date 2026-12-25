"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Search, ShoppingCart, Store } from "lucide-react";
import { useCart } from "./CartProvider";

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { cartCount } = useCart();
  const [query, setQuery] = useState("");

  // En "/" el landing editorial split ya integra su propia barra superior
  if (pathname === "/") {
    return null;
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="flex items-baseline gap-1 shrink-0">
          <span className="text-xs font-medium text-slate-400">#</span>
          <span className="font-serif-display text-lg font-bold tracking-tight text-[#1b2232]">
            PAYFLOW.
          </span>
        </Link>

        <form
          onSubmit={handleSearch}
          className="relative hidden w-full max-w-xs md:block"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos..."
            className="w-full rounded-full bg-[#f5f5f5] py-2 pl-4 pr-10 text-xs text-slate-700 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-slate-900/10"
          />
          <button
            type="submit"
            aria-label="Buscar"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </form>

        <nav className="flex items-center gap-3">
          <Link
            href="/shop"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              pathname.startsWith("/shop")
                ? "bg-[#1b2232] text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            <span>Catálogo</span>
          </Link>

          <Link
            href="/cart"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              pathname.startsWith("/cart")
                ? "bg-[#1b2232] text-white"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>{cartCount}</span>
          </Link>

          <Link
            href="/ops"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              pathname.startsWith("/ops")
                ? "bg-[#1e2638] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Consola Ops</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
