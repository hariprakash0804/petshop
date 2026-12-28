import { create } from 'zustand';

export interface ServerCartItem {
  id: string;
  variantId: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  lineTotal: number;
  availableStock: number;
  variantName: string;
  variantSku: string;
  product: {
    id: string;
    name: string;
    slug: string;
    brandName: string;
    categoryName: string;
    imageUrl?: string | null;
  };
}

export interface ServerCart {
  id: string | null;
  items: ServerCartItem[];
  itemCount: number;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  warnings: string[];
}

interface CartStore {
  drawerOpen: boolean;
  cart: ServerCart;
  toast: string | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  setCart: (cart: ServerCart) => void;
  showToast: (msg: string) => void;
  totalCount: () => number;
}

const emptyCart: ServerCart = {
  id: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  discountTotal: 0,
  shippingTotal: 0,
  grandTotal: 0,
  warnings: [],
};

export const useCartStore = create<CartStore>((set, get) => ({
  drawerOpen: false,
  cart: emptyCart,
  toast: null,
  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  setCart: (cart) => set({ cart }),
  showToast: (msg) => {
    set({ toast: msg });
    setTimeout(() => {
      if (get().toast === msg) {
        set({ toast: null });
      }
    }, 3000);
  },
  totalCount: () => get().cart.itemCount,
}));
