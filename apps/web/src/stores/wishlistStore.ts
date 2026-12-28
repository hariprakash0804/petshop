import { create } from 'zustand';

const GUEST_WISHLIST_KEY = 'petshop_guest_wishlist';

function readGuestWishlist(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeGuestWishlist(ids: string[]): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(ids));
  }
}

interface WishlistStore {
  guestIds: string[];
  serverIds: string[];
  setServerIds: (ids: string[]) => void;
  toggleGuestId: (productId: string) => void;
  clearGuestIds: () => void;
  isWishlisted: (productId: string, isAuthenticated: boolean) => boolean;
  count: (isAuthenticated: boolean) => number;
}

export const useWishlistStore = create<WishlistStore>((set, get) => ({
  guestIds: readGuestWishlist(),
  serverIds: [],
  setServerIds: (ids) => set({ serverIds: ids }),
  toggleGuestId: (productId) =>
    set((state) => {
      const exists = state.guestIds.includes(productId);
      const next = exists
        ? state.guestIds.filter((id) => id !== productId)
        : [...state.guestIds, productId];
      writeGuestWishlist(next);
      return { guestIds: next };
    }),
  clearGuestIds: () => {
    writeGuestWishlist([]);
    set({ guestIds: [] });
  },
  isWishlisted: (productId, isAuthenticated) =>
    isAuthenticated
      ? get().serverIds.includes(productId)
      : get().guestIds.includes(productId),
  count: (isAuthenticated) =>
    isAuthenticated ? get().serverIds.length : get().guestIds.length,
}));
