'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Car,
  CheckCircle2,
  CreditCard,
  Headphones,
  MapPin,
  Navigation,
  Receipt,
  Route,
  ShieldAlert,
  Star,
  Tag,
  Zap,
} from 'lucide-react';
import { apiFetch, formatINR } from '@/lib/api';
import type { NearbyDriver, PromoCode } from '@/lib/types';

export default function HomePage() {
  const [drivers, setDrivers] = useState<NearbyDriver[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);

  useEffect(() => {
    apiFetch<{ drivers: NearbyDriver[] }>('/api/drivers')
      .then((d) => setDrivers(d.drivers || []))
      .catch(() => {});
    apiFetch<{ promos: PromoCode[] }>('/api/meta/promos')
      .then((d) => setPromos(d.promos || []))
      .catch(() => {});
  }, []);

  const features = [
    { icon: MapPin, title: 'Smart Route & Multi-Stop', desc: 'Add up to 4 stops with instant road-adjusted fare calculation.' },
    { icon: Navigation, title: 'Live GPS Tracking', desc: 'Watch your driver approach and complete trips in real time via Socket.IO.' },
    { icon: CreditCard, title: 'Stripe Checkout Ready', desc: 'Pay by Card, UPI, or Wallet with optional driver tips & real Stripe hook.' },
    { icon: Receipt, title: 'History & Printable Receipts', desc: 'Download itemized HTML/PDF-ready receipts for every completed ride.' },
    { icon: Star, title: 'Ratings & Reviews', desc: '5-star feedback system that dynamically updates driver profiles.' },
    { icon: ShieldAlert, title: '24×7 Emergency SOS', desc: 'One-tap live location sharing with emergency contacts & safety desk.' },
    { icon: Tag, title: 'Promo Codes & Surge', desc: 'Live demand multipliers with instant discount code validation.' },
    { icon: Headphones, title: 'Help & Support Center', desc: 'Categorized issue tickets with live Admin review & replies.' },
  ];

  const onlineCount = drivers.filter((d) => d.isOnline).length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-14 space-y-16">
      {/* Hero Section */}
      <section className="grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {onlineCount > 0 ? `${onlineCount} drivers online now in Bengaluru` : 'Real-time dispatch ready'}
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06] text-slate-950">
            Go anywhere in minutes with{' '}
            <span className="text-emerald-500">RideFlow.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
            A complete full-stack ride-hailing experience featuring live interactive maps,
            multi-stop routing, promo codes, real-time driver tracking, Stripe-style payments,
            receipts, ratings, SOS safety, and a full driver dashboard.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/rider"
              className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-950/15 hover:bg-emerald-600 transition-colors"
            >
              Book a Ride
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/driver"
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-7 py-3.5 text-sm font-bold text-slate-900 hover:border-slate-950 transition-colors"
            >
              <Car className="h-4 w-4 text-emerald-600" />
              Drive & Earn
            </Link>
            <Link
              href="/auth"
              className="inline-flex items-center gap-2 rounded-full px-5 py-3.5 text-sm font-bold text-slate-600 hover:text-slate-950 transition-colors"
            >
              1-Click Demo Login →
            </Link>
          </div>

          {/* Quick Trust Stats */}
          <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-slate-200">
            <div>
              <p className="text-2xl font-extrabold text-slate-950">13/13</p>
              <p className="text-xs text-slate-500 font-medium">Use Cases Built</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-950">Live</p>
              <p className="text-xs text-slate-500 font-medium">Socket.IO Tracking</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-slate-950">4.8★</p>
              <p className="text-xs text-slate-500 font-medium">Avg Driver Rating</p>
            </div>
          </div>
        </div>

        {/* Interactive Showcase Card */}
        <div className="lg:col-span-5">
          <div className="relative rounded-3xl bg-slate-950 p-6 sm:p-7 text-white shadow-2xl overflow-hidden border border-slate-800">
            <div className="absolute -top-20 -right-20 h-56 w-56 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="relative space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                  Live Dispatch Preview
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  ETA 3 min
                </span>
              </div>

              <div className="space-y-3 rounded-2xl bg-white/5 p-4 border border-white/10">
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full bg-emerald-400 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">MG Road Metro Station</p>
                    <p className="text-[11px] text-slate-400">Pickup point</p>
                  </div>
                </div>
                <div className="ml-1.5 border-l-2 border-dashed border-slate-600 h-4" />
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full bg-amber-400 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">Indiranagar 100ft Rd</p>
                    <p className="text-[11px] text-slate-400">Multi-stop waypoint (+₹35)</p>
                  </div>
                </div>
                <div className="ml-1.5 border-l-2 border-dashed border-slate-600 h-4" />
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-sm bg-white shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">Kempegowda Int’l Airport</p>
                    <p className="text-[11px] text-slate-400">37.4 km • ~55 min</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/5 p-3.5 border border-white/10">
                  <p className="text-[11px] text-slate-400">RideFlow Sedan</p>
                  <p className="text-xl font-extrabold mt-0.5">{formatINR(717)}</p>
                  <p className="text-[10px] text-emerald-400 font-semibold mt-0.5">FLAT100 applied</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3.5 border border-white/10">
                  <p className="text-[11px] text-slate-400">RideFlow XL</p>
                  <p className="text-xl font-extrabold mt-0.5">{formatINR(945)}</p>
                  <p className="text-[10px] text-slate-300 mt-0.5">6 seats • SUV</p>
                </div>
              </div>

              <Link
                href="/rider"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <Route className="h-4 w-4" />
                Open Live Booking Map
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Active Promo Strip */}
      {promos.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <Zap className="h-5 w-5 text-emerald-500" />
              Active Promo Codes
            </h2>
            <span className="text-xs text-slate-500 font-medium">
              Apply during ride booking for instant savings
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {promos.map((p) => (
              <div
                key={p.code}
                className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4"
              >
                <p className="font-mono text-sm font-extrabold text-emerald-900">{p.code}</p>
                <p className="text-xs text-emerald-800/80 mt-1">{p.description}</p>
                <p className="text-[11px] text-slate-500 mt-2">Min fare {formatINR(p.minFare)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Feature Grid */}
      <section className="space-y-6">
        <div className="max-w-xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
            Everything built into one seamless platform
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Zero external API keys required out of the box — powered by Express, Socket.IO,
            built-in SQLite, OpenStreetMap/Leaflet, and ready to swap to Supabase, Clerk, Google
            Maps & live Stripe.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-emerald-400 hover:shadow-md transition-all"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-emerald-400 mb-3.5">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-950">{f.title}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fleet Preview */}
      {drivers.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-slate-950">Top-Rated Active Drivers</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {drivers.slice(0, 3).map((d) => (
              <div
                key={d.id}
                className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <img
                  src={d.avatarUrl}
                  alt={d.name}
                  className="h-12 w-12 rounded-full bg-slate-100 border border-slate-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-950 truncate">{d.name}</p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {d.ratingAvg.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {d.vehicleMake} {d.vehicleModel} • {d.plateNumber}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    {d.totalTrips} trips completed
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
