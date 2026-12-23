'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch, getToken, setToken } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { User, PaymentMethod, NotificationItem } from '@/lib/types';

interface Toast {
  id: string;
  title: string;
  body?: string;
  type?: 'info' | 'success' | 'warning' | 'error';
}

interface AuthContextValue {
  user: User | null;
  paymentMethods: PaymentMethod[];
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, any>) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  switchRole: (role: 'rider' | 'driver') => Promise<User>;
  markAllNotificationsRead: () => Promise<void>;
  addToast: (toast: Omit<Toast, 'id'>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getToken()) return;
    try {
      const data = await apiFetch<{ notifications: NotificationItem[] }>(
        '/api/meta/notifications'
      );
      setNotifications(data.notifications || []);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setPaymentMethods([]);
      setNotifications([]);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User; paymentMethods: PaymentMethod[] }>(
        '/api/auth/me'
      );
      setUser(data.user);
      setPaymentMethods(data.paymentMethods || []);
      await refreshNotifications();
    } catch {
      setToken(null);
      setUser(null);
      setPaymentMethods([]);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Bind Socket.IO personal notification channel
  useEffect(() => {
    if (!user?.id) return;
    const socket = getSocket();
    socket.emit('join:user', user.id);

    const handleNotif = (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev]);
      addToast({
        title: notif.title,
        body: notif.body,
        type:
          notif.type === 'sos' || notif.type === 'warning'
            ? 'warning'
            : notif.type === 'payment'
            ? 'success'
            : 'info',
      });
    };

    socket.on('notification:new', handleNotif);
    return () => {
      socket.off('notification:new', handleNotif);
    };
  }, [user?.id, addToast]);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshUser();
    return data.user;
  };

  const register = async (payload: Record<string, any>): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshUser();
    return data.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setPaymentMethods([]);
    setNotifications([]);
  };

  const switchRole = async (role: 'rider' | 'driver'): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>('/api/profile/role', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshUser();
    addToast({
      title: `Switched to ${role === 'driver' ? 'Driver' : 'Rider'} mode`,
      type: 'success',
    });
    return data.user;
  };

  const markAllNotificationsRead = async () => {
    if (!getToken()) return;
    await apiFetch('/api/meta/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        paymentMethods,
        notifications,
        unreadCount,
        loading,
        login,
        register,
        logout,
        refreshUser,
        switchRole,
        markAllNotificationsRead,
        addToast,
      }}
    >
      {children}

      {/* Floating Toast Container */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl border p-4 shadow-xl backdrop-blur-md transition-all ${
              t.type === 'warning'
                ? 'bg-red-950/95 border-red-700/60 text-white'
                : t.type === 'error'
                ? 'bg-red-600 text-white border-red-500'
                : t.type === 'success'
                ? 'bg-slate-950/95 border-emerald-500/60 text-white'
                : 'bg-slate-950/95 border-slate-700/70 text-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold leading-tight">{t.title}</p>
                {t.body && (
                  <p className="text-xs text-slate-300 mt-1 leading-snug">{t.body}</p>
                )}
              </div>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-white text-xs px-1"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
