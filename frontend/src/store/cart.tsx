import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CatalogProduct } from './storeApi';

export interface CartItem { productId: number; name: string; code: string; category: string; price: number; stock: number; quantity: number }

interface CartState {
  items: CartItem[];
  count: number;
  total: number;
  add: (product: CatalogProduct, quantity?: number) => void;
  setQuantity: (productId: number, quantity: number) => void;
  remove: (productId: number) => void;
  clear: () => void;
}

const KEY = 'lacentral.cart';
const CartContext = createContext<CartState | null>(null);

function load(): CartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(i => i && typeof i.productId === 'number' && i.quantity > 0) : [];
  } catch { return []; }
}

/** Carrito guardado en el navegador: sobrevive a recargas y no requiere sesión hasta confirmar el pedido. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* sin almacenamiento */ } }, [items]);

  const value = useMemo<CartState>(() => {
    const limit = (quantity: number, stock: number) => Math.max(1, Math.min(quantity, Math.max(stock, 1), 999));
    return {
      items,
      count: items.reduce((n, i) => n + i.quantity, 0),
      total: items.reduce((n, i) => n + i.quantity * i.price, 0),
      add: (p, quantity = 1) => setItems(list => {
        const existing = list.find(i => i.productId === p.id);
        if (existing) return list.map(i => i.productId === p.id ? { ...i, price: p.price, stock: p.stock, quantity: limit(i.quantity + quantity, p.stock) } : i);
        return [...list, { productId: p.id, name: p.name, code: p.code, category: p.category, price: p.price, stock: p.stock, quantity: limit(quantity, p.stock) }];
      }),
      setQuantity: (id, quantity) => setItems(list => list.map(i => i.productId === id ? { ...i, quantity: limit(quantity, i.stock) } : i)),
      remove: id => setItems(list => list.filter(i => i.productId !== id)),
      clear: () => setItems([]),
    };
  }, [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart debe usarse dentro de CartProvider.');
  return context;
}
