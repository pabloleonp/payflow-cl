"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface CartProduct {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  priceClp: number;
  stock: number;
  badge: string | null;
}

export interface CartItem {
  product: CartProduct;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  cartCount: number;
  totals: {
    subtotalClp: number;
    taxClp: number;
    totalClp: number;
  };
  hydrated: boolean;
  addToCart: (product: CartProduct, qty?: number) => void;
  updateQty: (productId: string, delta: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  seedIfEmpty: (products: CartProduct[]) => void;
}

const STORAGE_KEY = "payflow_cl_cart_v1";

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }, [items, hydrated]);

  const addToCart = useCallback((product: CartProduct, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(i.quantity + qty, product.stock) }
            : i
        );
      }
      return [...prev, { product, quantity: Math.min(qty, product.stock) }];
    });
  }, []);

  const updateQty = useCallback((productId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((i) =>
          i.product.id === productId
            ? {
                ...i,
                quantity: Math.min(i.quantity + delta, i.product.stock),
              }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const seedIfEmpty = useCallback((products: CartProduct[]) => {
    setItems((prev) => {
      if (prev.length > 0 || products.length === 0) return prev;
      return products.slice(0, 2).map((p) => ({ product: p, quantity: 1 }));
    });
  }, []);

  const cartCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const totals = useMemo(() => {
    const totalClp = items.reduce(
      (sum, item) => sum + item.product.priceClp * item.quantity,
      0
    );
    const subtotalClp = Math.round(totalClp / 1.19);
    const taxClp = totalClp - subtotalClp;
    return { subtotalClp, taxClp, totalClp };
  }, [items]);

  const value = useMemo(
    () => ({
      items,
      cartCount,
      totals,
      hydrated,
      addToCart,
      updateQty,
      removeItem,
      clearCart,
      seedIfEmpty,
    }),
    [
      items,
      cartCount,
      totals,
      hydrated,
      addToCart,
      updateQty,
      removeItem,
      clearCart,
      seedIfEmpty,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
