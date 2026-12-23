'use client';

import React, { useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Car,
  CheckCircle2,
  Clock,
  DollarSign,
  Navigation,
  Power,
  Star,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch, formatINR } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { Ride } from '@/lib/types';

const MapCanvas = dynamic(() => import('@/components/MapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] w-full items-center justify-center rounded-2xl bg-slate-200/70 text-sm font-semibold text-slate-500">
      Loading dispatch map...
    </div>
  ),
});

interface EarningsData {
  totalEarnings: number;
  todayEarnings: number;
  driverSharePercent: number;
  totalTrips: number;
  ratingAvg: number;
  ratingCount: number;
  isOnline: boolean;
  recentRatings: Array<{
    id: string;
    stars: number;
    comment: string;
    tags: string[];
    riderName: string;
    createdAt: string;
  }>;
}

export default function DriverPage() {
  const { user, addToast, switchRole } = useAuth();
  const [availableRides, setAvailableRides] = useState<Ride[]>([]);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [driverPos, setDriverPos] = useState<{ lat: number; lng: number } | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const canDrive = user && (user.role === 'driver' || user.role === 'admin');

  const refreshAll = useCallback(async () => {
    if (!canDrive) {
      setLoading(false);
      return;
    }
    try {
      const [avail, active, earn] = await Promise.all([
        apiFetch<{ rides: Ride[] }>('/api/rides/available'),
        apiFetch<{ ride: Ride | null }>('/api/rides/active'),
        apiFetch<{ earnings: EarningsData }>('/api/drivers/me/earnings'),
      ]);
      setAvailableRides(avail.rides || []);
      setActiveRide(active.ride || null);
      if (active.ride?.driverLat && active.ride?.driverLng) {
        setDriverPos({ lat: active.ride.driverLat, lng: active.ride.driverLng });
      }
      setEarnings(earn.earnings);
      setIsOnline(earn.earnings.isOnline);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [canDrive]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Real-time ride requests over Socket.IO
  useEffect(() => {
    if (!canDrive) return;
    const socket = getSocket();

    const handleNewRide = (ride: Ride) => {
      if (ride.status === 'requested') {
        setAvailableRides((prev) => [ride, ...prev.filter((r) => r.id !== ride.id)]);
        addToast({
          title: 'New Ride Request!',
          body: `${ride.pickup.address} → ${ride.dropoff.address} (${formatINR(ride.estimatedFare)})`,
          type: 'info',
        });
      }
    };

    const handleRideUpdated = (ride: Ride) => {
      if (ride.status !== 'requested') {
        setAvailableRides((prev) => prev.filter((r) => r.id !== ride.id));
      }
      setActiveRide((curr) => (curr && curr.id === ride.id ? ride : curr));
    };

    const handleLoc = (loc: { rideId: string; lat: number; lng: number }) => {
      if (activeRide && loc.rideId === activeRide.id) {
        setDriverPos({ lat: loc.lat, lng: loc.lng });
      }
    };

    socket.on('ride:created', handleNewRide);
    socket.on('ride:updated', handleRideUpdated);
    socket.on('ride:driver_location', handleLoc);
    return () => {
      socket.off('ride:created', handleNewRide);
      socket.off('ride:updated', handleRideUpdated);
      socket.off('ride:driver_location', handleLoc);
    };
  }, [canDrive, activeRide, addToast]);

  const toggleOnline = async () => {
    const next = !isOnline;
    try {
      await apiFetch('/api/drivers/me/status', {
        method: 'PATCH',
        body: JSON.stringify({ isOnline: next }),
      });
      setIsOnline(next);
      addToast({ title: next ? 'You are now Online' : 'You are now Offline', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const handleAccept = async (rideId: string) => {
    try {
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${rideId}/accept`, {
        method: 'POST',
      });
      setActiveRide(data.ride);
      setAvailableRides((prev) => prev.filter((r) => r.id !== rideId));
      addToast({ title: 'Ride accepted! Live GPS started.', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const handleDecline = async (rideId: string) => {
    try {
      await apiFetch(`/api/rides/${rideId}/decline`, { method: 'POST' });
      setAvailableRides((prev) => prev.filter((r) => r.id !== rideId));
    } catch {
      // ignore
    }
  };

  const handleStatusUpdate = async (status: 'arriving' | 'in_progress' | 'completed') => {
    if (!activeRide) return;
    try {
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${activeRide.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      if (status === 'completed') {
        addToast({
          title: 'Trip Completed!',
          body: `You earned ${formatINR(Math.round(data.ride.finalFare * 0.85))}.`,
          type: 'success',
        });
        setActiveRide(null);
        setDriverPos(null);
        refreshAll();
      } else {
        setActiveRide(data.ride);
      }
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-950 text-emerald-400">
          <Car className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-950">Driver Partner Hub</h1>
        <p className="text-sm text-slate-600">
          Sign in with the demo driver account (<code>driver@rideflow.app</code>) to accept rides,
          broadcast live GPS, and track earnings.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-600"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  if (!canDrive) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-950">Switch to Driver Mode</h1>
        <p className="text-sm text-slate-600">
          You’re currently signed in as a Rider. Toggle into Driver mode to preview accepting ride
          requests and viewing earnings.
        </p>
        <button
          onClick={async () => {
            await switchRole('driver');
          }}
          className="rounded-full bg-emerald-500 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
        >
          Switch to Driver Mode
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">Driver Dashboard</h1>
          <p className="text-sm text-slate-500">
            Welcome back, {user.name}
            {user.driverProfile
              ? ` • ${user.driverProfile.vehicleMake} ${user.driverProfile.vehicleModel} (${user.driverProfile.plateNumber})`
              : ''}
          </p>
        </div>

        <button
          onClick={toggleOnline}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold shadow-sm transition-all cursor-pointer ${
            isOnline
              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          <Power className="h-4 w-4" />
          {isOnline ? 'Online — Accepting Rides' : 'Offline'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Today’s Earnings', value: formatINR(earnings?.todayEarnings || 0), icon: DollarSign, sub: '85% driver payout' },
          { label: 'Total Earnings', value: formatINR(earnings?.totalEarnings || 0), icon: TrendingUp, sub: 'All completed trips' },
          { label: 'Total Trips', value: String(earnings?.totalTrips || 0), icon: CheckCircle2, sub: 'Verified rides' },
          { label: 'Average Rating', value: `${(earnings?.ratingAvg || 4.8).toFixed(2)} ★`, icon: Star, sub: `${earnings?.ratingCount || 0} rider reviews` },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-emerald-400">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-950 mt-2">{kpi.value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Active Trip / Queue */}
        <div className="lg:col-span-5 space-y-4">
          {activeRide && (
            <div className="rounded-3xl bg-slate-950 p-5 text-white shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-400 capitalize">
                  Active: {activeRide.status.replace('_', ' ')}
                </span>
                <span className="font-mono text-sm font-bold text-emerald-400">
                  OTP: {activeRide.otp}
                </span>
              </div>

              <div>
                <p className="text-xs text-slate-400">Rider</p>
                <p className="text-base font-bold">{activeRide.rider?.name || 'Rider'}</p>
              </div>

              <div className="rounded-2xl bg-white/10 p-3.5 text-xs space-y-1.5">
                <p>
                  <strong className="text-emerald-400">Pickup:</strong> {activeRide.pickup.address}
                </p>
                {activeRide.stops.map((s, i) => (
                  <p key={i}>
                    <strong className="text-amber-400">Stop {i + 1}:</strong> {s.address}
                  </p>
                ))}
                <p>
                  <strong className="text-white">Drop-off:</strong> {activeRide.dropoff.address}
                </p>
                <div className="flex justify-between pt-2 border-t border-white/10 text-emerald-300 font-bold">
                  <span>{activeRide.distanceKm} km</span>
                  <span>Est. Payout {formatINR(Math.round(activeRide.estimatedFare * 0.85))}</span>
                </div>
              </div>

              {activeRide.status === 'accepted' && (
                <button
                  onClick={() => handleStatusUpdate('arriving')}
                  className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Mark Arrived at Pickup
                </button>
              )}
              {activeRide.status === 'arriving' && (
                <button
                  onClick={() => handleStatusUpdate('in_progress')}
                  className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Start Trip to Destination
                </button>
              )}
              {activeRide.status === 'in_progress' && (
                <button
                  onClick={() => handleStatusUpdate('completed')}
                  className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Complete Trip & Collect Fare
                </button>
              )}
            </div>
          )}

          {/* Available Requests */}
          <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <Navigation className="h-4 w-4 text-emerald-500" />
                Incoming Requests ({availableRides.length})
              </h2>
              <button
                onClick={refreshAll}
                className="text-xs font-bold text-emerald-600 hover:underline cursor-pointer"
              >
                Refresh
              </button>
            </div>

            {loading ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading requests...</p>
            ) : availableRides.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
                <Clock className="h-6 w-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-600">No pending requests right now.</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Book a ride in another tab as a Rider to see it appear here live!
                </p>
              </div>
            ) : (
              availableRides.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200 p-4 space-y-3 hover:border-emerald-400 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                      {r.rideTypeName}
                    </span>
                    <span className="text-base font-extrabold text-emerald-700">
                      {formatINR(r.estimatedFare)}
                    </span>
                  </div>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-slate-800 truncate">From: {r.pickup.address}</p>
                    {r.stops.length > 0 && (
                      <p className="text-amber-700 font-semibold">
                        +{r.stops.length} intermediate stop{r.stops.length > 1 ? 's' : ''}
                      </p>
                    )}
                    <p className="font-semibold text-slate-800 truncate">To: {r.dropoff.address}</p>
                    <p className="text-slate-500">
                      {r.distanceKm} km • ~{r.durationMin} min • Rider: {r.rider?.name}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleDecline(r.id)}
                      className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Decline
                    </button>
                    <button
                      onClick={() => handleAccept(r.id)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-slate-950 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept Ride
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Map + Recent Ratings */}
        <div className="lg:col-span-7 space-y-5">
          <MapCanvas
            pickup={activeRide?.pickup || availableRides[0]?.pickup}
            dropoff={activeRide?.dropoff || availableRides[0]?.dropoff}
            stops={activeRide?.stops || availableRides[0]?.stops || []}
            driverLocation={driverPos}
            heightClass="h-[380px]"
          />

          <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-slate-950">Recent Rider Reviews</h2>
            {!earnings?.recentRatings?.length ? (
              <p className="text-xs text-slate-500">No reviews yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {earnings.recentRatings.map((rat) => (
                  <div key={rat.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-900">{rat.riderName}</p>
                      <span className="text-xs font-bold text-amber-500">
                        {'★'.repeat(rat.stars)}{'☆'.repeat(5 - rat.stars)}
                      </span>
                    </div>
                    {rat.comment && <p className="text-xs text-slate-600">{rat.comment}</p>}
                    {rat.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {rat.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
