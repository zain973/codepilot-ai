import { create } from "zustand";
import { api } from "../lib/api";

export interface CartItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price_cents: number;
}

interface CartState {
  items: CartItem[];
  totalCents: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  hydrate: () => Promise<void>;
  addItem: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  totalCents: 0,
  open: false,
  setOpen: (open) => set({ open }),

  hydrate: async () => {
    try {
      const cart = await api.get<{ items: CartItem[]; totalCents: number }>("/api/cart");
      set({ items: cart.items ?? [], totalCents: cart.totalCents });
    } catch {
      set({ items: [], totalCents: 0 });
    }
  },

  addItem: async (productId, quantity) => {
    await api.post("/api/cart/items", { productId, quantity });
    useCartStore.getState().hydrate();
  },

  updateQuantity: async (itemId, quantity) => {
    await api.patch(`/api/cart/items/${itemId}`, { quantity });
    useCartStore.getState().hydrate();
  },

  removeItem: async (itemId) => {
    await api.del(`/api/cart/items/${itemId}`);
    useCartStore.getState().hydrate();
  },
}));
