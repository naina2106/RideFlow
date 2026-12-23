'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Car,
  Clock,
  HelpCircle,
  LogOut,
  MapPin,
  Menu,
  Shield,
  User as UserIcon,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { useAuth } from './AuthContext';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, notifications, unreadCount, logout, switchRole, markAllNotificationsRead } =
    useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { href: '/rider', label: 'Book Ride', icon: MapPin },
    { href: '/driver', label: 'Driver Hub', icon: Car },
    { href: '/history', label: 'Rides', icon: Clock },
    { href: '/profile', label: 'Profile', icon: UserIcon },
    { href: '/support', label: 'Help', icon: HelpCircle },
  ];

  const handleRoleToggle = async () => {
    if (!user || user.role === 'admin') return;
    const nextRole = user.role === 'driver' ? 'rider' : 'driver';
    await switchRole(nextRole);
    router.push(nextRole === 'driver' ? '/driver' : '/rider');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400 shadow-sm group-hover:scale-105 transition-transform">
            <Car className="h-5 w-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-slate-950">
            Ride<span className="text-emerald-500">Flow</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1 rounded-full bg-slate-100/80 p-1 border border-slate-200/70">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {user.role !== 'admin' && (
                <button
                  onClick={handleRoleToggle}
                  title="Quickly switch between Rider and Driver view"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700 transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="capitalize">{user.role}</span>
                </button>
              )}
              {user.role === 'admin' && (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">
                  <Shield className="h-3.5 w-3.5" />
                  Admin
                </span>
              )}

              {/* Notifications */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    if (!notifOpen && unreadCount > 0) {
                      markAllNotificationsRead();
                    }
                  }}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden z-50">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <span className="text-sm font-bold text-slate-900">Notifications</span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.slice(0, 12).map((n) => (
                          <div key={n.id} className="px-4 py-3 hover:bg-slate-50">
                            <p className="text-xs font-bold text-slate-900">{n.title}</p>
                            <p className="text-xs text-slate-600 mt-0.5 leading-snug">{n.body}</p>
                            <p className="text-[10px] text-slate-400 mt-1">
                              {new Date(n.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Avatar + Logout */}
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white pl-1 pr-2.5 py-1 hover:bg-slate-50"
              >
                <img
                  src={
                    user.avatarUrl ||
                    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(user.name)}`
                  }
                  alt={user.name}
                  className="h-7 w-7 rounded-full bg-slate-100 object-cover"
                />
                <span className="hidden lg:inline text-xs font-semibold text-slate-800 max-w-24 truncate">
                  {user.name.split(' ')[0]}
                </span>
              </Link>

              <button
                onClick={() => {
                  logout();
                  router.push('/auth');
                }}
                title="Sign out"
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="rounded-full bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-600 transition-colors"
            >
              Sign in
            </Link>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="md:hidden flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                  active ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          {user && user.role !== 'admin' && (
            <button
              onClick={() => {
                setMenuOpen(false);
                handleRoleToggle();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-emerald-700 bg-emerald-50"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Switch to {user.role === 'driver' ? 'Rider' : 'Driver'} mode
            </button>
          )}
          {user && (
            <button
              onClick={() => {
                setMenuOpen(false);
                logout();
                router.push('/auth');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          )}
        </div>
      )}
    </header>
  );
}
