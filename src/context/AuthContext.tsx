import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  AuthUser,
  CartState,
  DistributorProfile,
  FavoriteRecord,
  NotificationItem,
  QuickReorderItem,
  RetailerProfile,
  VerifiedDistributorOption,
} from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  dbUser: AuthUser | null;
  retailer: RetailerProfile | null;
  distributor: DistributorProfile | null;
  verifiedDistributors: VerifiedDistributorOption[];
  assignedDistributor: VerifiedDistributorOption | null;
  cart: CartState;
  notifications: NotificationItem[];
  favorites: FavoriteRecord[];
  quickReorderItems: QuickReorderItem[];
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
  updateCartItem: (listingId: number, quantity: number, buyMode?: 'unit' | 'case') => Promise<CartState>;
  toggleFavorite: (targetType: 'product' | 'brand' | 'distributor', targetId: number) => Promise<void>;
  markNotificationsRead: () => Promise<void>;
}

const EMPTY_CART: CartState = { groups: [], itemCount: 0, grandTotalPaise: 0 };

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [dbUser, setDbUser] = useState<AuthUser | null>(null);
  const [retailer, setRetailer] = useState<RetailerProfile | null>(null);
  const [distributor, setDistributor] = useState<DistributorProfile | null>(null);
  const [verifiedDistributors, setVerifiedDistributors] = useState<VerifiedDistributorOption[]>([]);
  const [assignedDistributor, setAssignedDistributor] = useState<VerifiedDistributorOption | null>(null);
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteRecord[]>([]);
  const [quickReorderItems, setQuickReorderItems] = useState<QuickReorderItem[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const apiFetch = useCallback(
    async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      const activeUser = auth.currentUser;
      const freshToken = activeUser ? await activeUser.getIdToken() : idToken;
      if (freshToken) {
        headers.set('Authorization', `Bearer ${freshToken}`);
      }

      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [idToken]
  );

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setIdToken(null);
      setDbUser(null);
      setRetailer(null);
      setDistributor(null);
      setVerifiedDistributors([]);
      setAssignedDistributor(null);
      setCart(EMPTY_CART);
      setNotifications([]);
      setFavorites([]);
      setQuickReorderItems([]);
      setAuthLoading(false);
      return;
    }

    try {
      const token = await user.getIdToken();
      setIdToken(token);
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to authenticate session');
      }
      setDbUser(data.user);
      setRetailer(data.retailer);
      setDistributor(data.distributor);
      setVerifiedDistributors(data.verifiedDistributors || []);
      setAssignedDistributor(data.assignedDistributor || null);
      setCart(data.cart || EMPTY_CART);
      setNotifications(data.notifications || []);
      setFavorites(data.favorites || []);
      setQuickReorderItems(data.quickReorderItems || []);
      setAuthError(null);
    } catch (err: any) {
      console.error('Session sync failed:', err);
      setAuthError(err.message || 'Unable to sync account.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      loadProfile(user);
    });
    return () => unsub();
  }, [loadProfile]);

  const refreshMe = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await loadProfile(cred.user);
    } catch (err: any) {
      console.error('Google sign-in failed:', err);
      setAuthError(err.message || 'Sign-in cancelled or failed.');
      throw err;
    }
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    await loadProfile(null);
  }, [loadProfile]);

  const updateCartItem = useCallback(
    async (listingId: number, quantity: number, buyMode: 'unit' | 'case' = 'unit') => {
      const nextCart = await apiFetch<CartState>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ listingId, quantity, buyMode }),
      });
      setCart(nextCart);
      return nextCart;
    },
    [apiFetch]
  );

  const toggleFavorite = useCallback(
    async (targetType: 'product' | 'brand' | 'distributor', targetId: number) => {
      const data = await apiFetch<{ favorites: FavoriteRecord[] }>('/api/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId }),
      });
      setFavorites(data.favorites);
    },
    [apiFetch]
  );

  const markNotificationsRead = useCallback(async () => {
    await apiFetch('/api/notifications/read', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }, [apiFetch]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        dbUser,
        retailer,
        distributor,
        verifiedDistributors,
        assignedDistributor,
        cart,
        notifications,
        favorites,
        quickReorderItems,
        authLoading,
        authError,
        signInWithGoogle,
        signOut,
        refreshMe,
        apiFetch,
        updateCartItem,
        toggleFavorite,
        markNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
