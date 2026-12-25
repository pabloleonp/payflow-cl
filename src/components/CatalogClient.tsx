"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Search } from "lucide-react";
import { formatClp } from "@/lib/format";
import { getProductImage } from "@/lib/product-images";
import { useCart, type CartProduct } from "./CartProvider";

export function CatalogClient({
  products,
  initialQuery = "",
}: {
  products: CartProduct[];
  initialQuery?: string;
}) {
  const { items, cartCount, addToCart, seedIfEmpty, hydrated } = useCart();
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  useEffect(() => {
    if (hydrated) {
      seedIfEmpty(products);
    }
  }, [hydrated, products, seedIfEmpty]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(products.map((p) => p.category)));
    return ["Todos", ...cats];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === "Todos" || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">
            Colección Estudio · CLP
          </p>
          <h1 className="mt-1 font-serif-display text-4xl font-bold text-[#1b2232]">
            Catálogo.
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar productos..."
              className="w-56 rounded-full bg-white py-2 pl-4 pr-9 text-xs text-slate-700 shadow-sm outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          </div>

          <Link
            href="/cart"
            className="inline-flex items-center gap-2 rounded-full bg-[#f05033] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_24px_-8px_rgba(240,80,51,0.55)] transition hover:bg-[#dc4226]"
          >
            <span>Ir al carrito ({cartCount})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Filtros de categoría */}
      <div className="mb-8 flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
              selectedCategory === cat
                ? "bg-[#1b2232] text-white"
                : "bg-white text-slate-600 shadow-sm hover:bg-slate-100"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grilla editorial */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-sm bg-white p-12 text-center text-sm text-slate-500 shadow-sm">
          No se encontraron productos para &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const inCart = items.find((i) => i.product.id === product.id);
            return (
              <div
                key={product.id}
                className="group flex flex-col justify-between overflow-hidden rounded-sm bg-white p-5 shadow-[0_18px_50px_-28px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f4f3ef]">
                    <img
                      src={getProductImage(product.sku)}
                      alt={product.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    {product.badge && (
                      <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-[#1b2232] backdrop-blur">
                        {product.badge}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {product.category} · {product.sku}
                    </p>
                    <h2 className="font-serif-display text-lg font-bold leading-snug text-[#1b2232]">
                      {product.name}
                    </h2>
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {product.description}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-base font-bold text-[#1b2232]">
                      {formatClp(product.priceClp)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Stock: {product.stock}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                      inCart
                        ? "bg-[#f05033] text-white"
                        : "border border-slate-200 text-[#1b2232] hover:border-[#1b2232] hover:bg-[#1b2232] hover:text-white"
                    }`}
                  >
                    {inCart ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>En carrito ({inCart.quantity})</span>
                      </>
                    ) : (
                      <span>+ Agregar</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
