import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  checkIsAdminRecord,
  ensurePrimaryAdminRecord,
  subscribeCategories,
  subscribeHomepageConfig,
  subscribePublishedProducts,
  subscribeStoreSettings,
  subscribeUserWishlist,
  syncUserProfile,
  toggleWishlistProduct,
} from '../services/storeService';
import type { CartItem, Category, HomepageConfig, Product, StoreSettings } from '../types';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_STORE_SETTINGS,
  getAvailableStockForSize,
  isAdminEmail,
} from '../utils/commerce';
import {
  logoutAuthCookies,
  syncAuthRoleSession,
} from '../services/adminAuthService';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface StoreContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  settings: StoreSettings;
  homepageConfig: HomepageConfig;
  categories: Category[];
  usingDefaultCategories: boolean;
  products: Product[];
  productsLoading: boolean;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, size: string, color: string, quantity?: number) => boolean;
  updateCartQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  removeFromCart: (productId: string, size: string, color: string) => void;
  clearCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  recentlyViewedIds: string[];
  recordRecentlyViewed: (productId: string) => void;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'shoebox_cart_v1';
const RECENT_STORAGE_KEY = 'shoebox_recent_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [homepageConfig, setHomepageConfig] = useState<HomepageConfig>(DEFAULT_HOMEPAGE_CONFIG);
  const [firestoreCategories, setFirestoreCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastMessage['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  useEffect(() => {
    const unsubSettings = subscribeStoreSettings(setSettings);
    const unsubHomepage = subscribeHomepageConfig(setHomepageConfig);
    const unsubCategories = subscribeCategories(setFirestoreCategories);
    const unsubProducts = subscribePublishedProducts((items) => {
      setProducts(items);
      setProductsLoading(false);
    });
    return () => {
      unsubSettings();
      unsubHomepage();
      unsubCategories();
      unsubProducts();
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        if (nextUser.emailVerified) {
          syncUserProfile(nextUser).catch(() => {});
        }
        const roleSync = await syncAuthRoleSession(nextUser);
        const bootstrapAdmin = Boolean(nextUser.emailVerified && isAdminEmail(nextUser.email));
        const dbAdmin = nextUser.emailVerified ? await checkIsAdminRecord(nextUser.uid) : false;
        const serverApproved = roleSync?.role === 'ADMIN';
        const verifiedAdmin = serverApproved && (bootstrapAdmin || dbAdmin);
        if (verifiedAdmin && bootstrapAdmin && !dbAdmin) {
          ensurePrimaryAdminRecord(nextUser).catch(() => {});
        }
        setIsAdmin(verifiedAdmin);
      } else {
        logoutAuthCookies().catch(() => {});
        setIsAdmin(false);
        setWishlistIds([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setWishlistIds([]);
      return;
    }
    const unsub = subscribeUserWishlist(user.uid, setWishlistIds);
    return unsub;
  }, [authReady, user]);

  const categories = useMemo(
    () => (firestoreCategories.length > 0 ? firestoreCategories : DEFAULT_CATEGORIES),
    [firestoreCategories]
  );

  const addToCart = useCallback(
    (product: Product, size: string, color: string, quantity = 1): boolean => {
      if (!size) {
        showToast('Please select a shoe size before adding to bag.', 'error');
        return false;
      }
      const available = getAvailableStockForSize(product, size);
      if (available <= 0) {
        showToast(`Size ${size} is currently out of stock.`, 'error');
        return false;
      }

      let added = false;
      setCart((prev) => {
        const existingIndex = prev.findIndex(
          (c) => c.productId === product.id && c.size === size && c.color === color
        );
        if (existingIndex >= 0) {
          const current = prev[existingIndex];
          const nextQty = current.quantity + quantity;
          if (nextQty > available) {
            showToast(`Only ${available} pair(s) available in Size ${size}.`, 'error');
            return prev;
          }
          added = true;
          const next = [...prev];
          next[existingIndex] = { ...current, quantity: nextQty, maxAvailable: available };
          return next;
        }

        if (quantity > available) {
          showToast(`Only ${available} pair(s) available in Size ${size}.`, 'error');
          return prev;
        }
        added = true;
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            brand: product.brand,
            sku: product.sku,
            image: product.images[0] || '',
            size,
            color,
            sellingPrice: product.sellingPrice,
            mrp: product.mrp,
            quantity,
            maxAvailable: available,
          },
        ];
      });

      if (added) {
        showToast(`${product.name} (Size ${size}) added to bag.`, 'success');
      }
      return added;
    },
    [showToast]
  );

  const updateCartQuantity = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter(
            (c) => !(c.productId === productId && c.size === size && c.color === color)
          )
        );
        return;
      }
      setCart((prev) =>
        prev.map((c) => {
          if (c.productId === productId && c.size === size && c.color === color) {
            const capped = Math.min(quantity, Math.max(1, c.maxAvailable));
            if (quantity > c.maxAvailable) {
              showToast(`Only ${c.maxAvailable} pair(s) available in Size ${size}.`, 'info');
            }
            return { ...c, quantity: capped };
          }
          return c;
        })
      );
    },
    [showToast]
  );

  const removeFromCart = useCallback((productId: string, size: string, color: string) => {
    setCart((prev) =>
      prev.filter((c) => !(c.productId === productId && c.size === size && c.color === color))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast('Sign in to save shoes to your wishlist.', 'info');
        return;
      }
      const exists = wishlistIds.includes(productId);
      await toggleWishlistProduct(user.uid, productId, exists);
      showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'success');
    },
    [user, wishlistIds, showToast]
  );

  const recordRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <StoreContext.Provider
      value={{
        authReady,
        user,
        isAdmin,
        settings,
        homepageConfig,
        categories,
        usingDefaultCategories: firestoreCategories.length === 0,
        products,
        productsLoading,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        recentlyViewedIds,
        recordRecentlyViewed,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
