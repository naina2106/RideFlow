'use client';

import React, { useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  ShieldAlert,
  Star,
  Tag,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch, downloadReceiptHtml, formatINR } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import PaymentModal from '@/components/PaymentModal';
import RatingModal from '@/components/RatingModal';
import SosModal from '@/components/SosModal';
import type {
  FareEstimate,
  LocationPoint,
  NearbyDriver,
  PromoCode,
  Ride,
} from '@/lib/types';

const MapCanvas = dynamic(() => import('@/components/MapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] lg:h-[calc(100vh-100px)] w-full items-center justify-center rounded-2xl bg-slate-200/70 text-sm font-semibold text-slate-500">
      Loading interactive map...
    </div>
  ),
});

const STATUS_STEPS = ['requested', 'accepted', 'arriving', 'in_progress', 'completed'] as const;

export default function RiderPage() {
  const { user, paymentMethods, addToast } = useAuth();

  const [locations, setLocations] = useState<LocationPoint[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [nearbyDrivers, setNearbyDrivers] = useState<NearbyDriver[]>([]);

  const [pickup, setPickup] = useState<LocationPoint>({
    name: 'MG Road Metro Station',
    address: 'MG Road, Central Bengaluru',
    lat: 12.9756,
    lng: 77.6066,
  });
  const [dropoff, setDropoff] = useState<LocationPoint>({
    name: 'Koramangala 4th Block',
    address: '80 Feet Road, Koramangala, Bengaluru',
    lat: 12.9352,
    lng: 77.6245,
  });
  const [stops, setStops] = useState<LocationPoint[]>([]);
  const [pickMode, setPickMode] = useState<'pickup' | 'dropoff' | null>(null);

  const [estimates, setEstimates] = useState<FareEstimate[]>([]);
  const [selectedType, setSelectedType] = useState('comfort');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState('');
  const [selectedPaymentType, setSelectedPaymentType] = useState<'card' | 'upi' | 'wallet'>('card');

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [driverPos, setDriverPos] = useState<{ lat: number; lng: number } | null>(null);
  const [booking, setBooking] = useState(false);
  const [estimating, setEstimating] = useState(false);

  const [showPayModal, setShowPayModal] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Load initial meta data
  useEffect(() => {
    apiFetch<{ locations: LocationPoint[] }>('/api/meta/locations')
      .then((d) => setLocations(d.locations || []))
      .catch(() => {});
    apiFetch<{ promos: PromoCode[] }>('/api/meta/promos')
      .then((d) => setPromos(d.promos || []))
      .catch(() => {});
    apiFetch<{ drivers: NearbyDriver[] }>('/api/drivers')
      .then((d) => setNearbyDrivers(d.drivers || []))
      .catch(() => {});
  }, []);

  // Load active ride if logged in
  const loadActiveRide = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ ride: Ride | null }>('/api/rides/active');
      if (data.ride) {
        setActiveRide(data.ride);
        if (data.ride.driverLat && data.ride.driverLng) {
          setDriverPos({ lat: data.ride.driverLat, lng: data.ride.driverLng });
        }
      }
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadActiveRide();
  }, [loadActiveRide]);

  // Estimate fares whenever route or promo changes
  const fetchEstimate = useCallback(
    async (promoCodeToUse: string) => {
      if (!pickup?.lat || !dropoff?.lat) return;
      setEstimating(true);
      try {
        const data = await apiFetch<{
          estimates: FareEstimate[];
          promoError?: string;
        }>('/api/rides/fare-estimate', {
          method: 'POST',
          body: JSON.stringify({
            pickup,
            stops,
            dropoff,
            promoCode: promoCodeToUse,
          }),
        });
        setEstimates(data.estimates || []);
        if (promoCodeToUse && data.promoError) {
          setPromoMsg(data.promoError);
          setAppliedPromo('');
        } else if (promoCodeToUse) {
          const hit = data.estimates.find((e) => e.promoApplied);
          if (hit) {
            setPromoMsg(`Code ${hit.promoApplied} applied — save up to ${formatINR(hit.discountAmount)}!`);
            setAppliedPromo(hit.promoApplied);
          } else {
            setPromoMsg('Order subtotal is below minimum fare for this promo.');
            setAppliedPromo('');
          }
        }
      } catch {
        // ignore
      } finally {
        setEstimating(false);
      }
    },
    [pickup, stops, dropoff]
  );

  useEffect(() => {
    fetchEstimate(appliedPromo);
  }, [pickup, stops, dropoff, appliedPromo, fetchEstimate]);

  // Real-time Socket.IO subscription for active ride
  useEffect(() => {
    if (!activeRide?.id) return;
    const socket = getSocket();
    socket.emit('join:ride', activeRide.id);

    const handleRideUpdate = (updated: Ride) => {
      if (updated.id === activeRide.id) {
        setActiveRide(updated);
        if (updated.driverLat && updated.driverLng) {
          setDriverPos({ lat: updated.driverLat, lng: updated.driverLng });
        }
        if (updated.status === 'completed' && updated.paymentStatus === 'pending') {
          setShowPayModal(true);
        }
      }
    };

    const handleLocation = (loc: {
      rideId: string;
      lat: number;
      lng: number;
      etaMin?: number;
    }) => {
      if (loc.rideId !== activeRide.id) return;
      setDriverPos({ lat: loc.lat, lng: loc.lng });
      if (loc.etaMin !== undefined) {
        setActiveRide((prev) => (prev ? { ...prev, etaMin: loc.etaMin! } : prev));
      }
    };

    socket.on('ride:accepted', handleRideUpdate);
    socket.on('ride:status', handleRideUpdate);
    socket.on('ride:cancelled', handleRideUpdate);
    socket.on('ride:paid', handleRideUpdate);
    socket.on('ride:driver_location', handleLocation);

    return () => {
      socket.emit('leave:ride', activeRide.id);
      socket.off('ride:accepted', handleRideUpdate);
      socket.off('ride:status', handleRideUpdate);
      socket.off('ride:cancelled', handleRideUpdate);
      socket.off('ride:paid', handleRideUpdate);
      socket.off('ride:driver_location', handleLocation);
    };
  }, [activeRide?.id]);

  const handleMapClick = (lat: number, lng: number) => {
    if (!pickMode) return;
    const point: LocationPoint = {
      name: `Pinned (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
      address: `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      lat,
      lng,
    };
    if (pickMode === 'pickup') setPickup(point);
    else setDropoff(point);
    setPickMode(null);
    addToast({ title: `${pickMode === 'pickup' ? 'Pickup' : 'Drop-off'} pinned on map`, type: 'info' });
  };

  const addStop = () => {
    if (stops.length >= 4) return;
    const nextLoc = locations.find(
      (l) => l.address !== pickup.address && l.address !== dropoff.address && !stops.some((s) => s.address === l.address)
    ) || { address: 'Indiranagar 100ft Road', lat: 12.9784, lng: 77.6408 };
    setStops((prev) => [...prev, nextLoc]);
  };

  const handleBookRide = async () => {
    if (!user) {
      addToast({ title: 'Please sign in first to book a ride', type: 'warning' });
      return;
    }
    setBooking(true);
    try {
      const pm = paymentMethods.find((p) => p.type === selectedPaymentType);
      const data = await apiFetch<{ ride: Ride }>('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          pickup,
          dropoff,
          stops,
          rideType: selectedType,
          promoCode: appliedPromo,
          paymentMethodId: pm?.id || '',
          paymentMethodType: selectedPaymentType,
        }),
      });
      setActiveRide(data.ride);
      setDriverPos(null);
      addToast({
        title: 'Ride requested!',
        body: 'Searching for nearby drivers. You can also click Quick Match to demo instantly.',
        type: 'success',
      });
    } catch (err: any) {
      addToast({ title: err.message || 'Booking failed', type: 'error' });
    } finally {
      setBooking(false);
    }
  };

  const handleQuickMatch = async () => {
    if (!activeRide) return;
    try {
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${activeRide.id}/accept`, {
        method: 'POST',
      });
      setActiveRide(data.ride);
      if (data.ride.driverLat && data.ride.driverLng) {
        setDriverPos({ lat: data.ride.driverLat, lng: data.ride.driverLng });
      }
      addToast({
        title: `Matched with ${data.ride.driver?.name}!`,
        body: 'Live GPS tracking started.',
        type: 'success',
      });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const handleDemoStep = async (nextStatus: 'arriving' | 'in_progress' | 'completed') => {
    if (!activeRide) return;
    try {
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${activeRide.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, demoAdvance: true }),
      });
      setActiveRide(data.ride);
      if (nextStatus === 'completed') setShowPayModal(true);
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const handleCancelRide = async () => {
    if (!activeRide) return;
    try {
      const data = await apiFetch<{ ride: Ride; cancellationFee: number }>(
        `/api/rides/${activeRide.id}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Rider changed plans' }),
        }
      );
      setShowCancelConfirm(false);
      setActiveRide(null);
      setDriverPos(null);
      addToast({
        title: 'Ride Cancelled',
        body:
          data.cancellationFee > 0
            ? `Cancellation fee applied: ${formatINR(data.cancellationFee)}`
            : 'No cancellation fee charged.',
        type: 'warning',
      });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const selectedEstimate = estimates.find((e) => e.rideTypeId === selectedType);

  const renderRideIcon = (icon: string) => {
    switch (icon) {
      case 'bike':
        return <Bike className="h-5 w-5" />;
      case 'crown':
        return <Crown className="h-5 w-5" />;
      default:
        return <Car className="h-5 w-5" />;
    }
  };

  const currentStepIdx = activeRide ? STATUS_STEPS.indexOf(activeRide.status as any) : -1;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar Panel */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          {!user && (
            <div className="rounded-2xl bg-slate-950 p-4 text-white flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold">Sign in to book & track rides</p>
                <p className="text-slate-400">Preview fares freely, or use 1-click demo login.</p>
              </div>
              <Link
                href="/auth"
                className="shrink-0 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Sign in
              </Link>
            </div>
          )}

          {/* Active Ride Tracker OR Booking Form */}
          {activeRide ? (
            <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 capitalize">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    {activeRide.status.replace('_', ' ')}
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-950 mt-2">
                    {activeRide.status === 'requested' && 'Finding your driver...'}
                    {activeRide.status === 'accepted' && `Driver en route • ${activeRide.etaMin || 3} min`}
                    {activeRide.status === 'arriving' && 'Driver has arrived!'}
                    {activeRide.status === 'in_progress' && `Heading to destination • ${activeRide.etaMin || 8} min`}
                    {activeRide.status === 'completed' && 'You’ve arrived!'}
                  </h2>
                </div>
                {activeRide.otp && activeRide.status !== 'completed' && (
                  <div className="rounded-2xl bg-slate-950 px-3.5 py-2 text-center text-white">
                    <p className="text-[9px] uppercase tracking-wider text-slate-400">OTP</p>
                    <p className="text-base font-extrabold tracking-widest text-emerald-400">
                      {activeRide.otp}
                    </p>
                  </div>
                )}
              </div>

              {/* Status Timeline */}
              <div className="flex items-center gap-1">
                {STATUS_STEPS.map((st, idx) => (
                  <div
                    key={st}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      idx <= currentStepIdx ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>

              {/* Driver Info Card */}
              {activeRide.driver && (
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <img
                    src={activeRide.driver.avatarUrl}
                    alt={activeRide.driver.name}
                    className="h-12 w-12 rounded-full bg-white border border-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-950 truncate">
                        {activeRide.driver.name}
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {activeRide.driver.ratingAvg.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate">
                      {activeRide.driver.vehicleMake} {activeRide.driver.vehicleModel} •{' '}
                      {activeRide.driver.vehicleColor}
                    </p>
                    <p className="text-xs font-mono font-bold text-slate-900 mt-0.5">
                      {activeRide.driver.plateNumber}
                    </p>
                  </div>
                </div>
              )}

              {/* Route Summary */}
              <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs border border-slate-200/70">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate font-semibold text-slate-800">{activeRide.pickup.address}</span>
                </div>
                {activeRide.stops.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 pl-0.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                    <span className="truncate text-slate-600">Stop {i + 1}: {s.address}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-950 shrink-0" />
                  <span className="truncate font-semibold text-slate-800">{activeRide.dropoff.address}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-600">
                  <span>{activeRide.distanceKm} km • {activeRide.durationMin} min</span>
                  <span className="font-extrabold text-slate-950 text-sm">
                    {formatINR(activeRide.finalFare || activeRide.estimatedFare)}
                  </span>
                </div>
              </div>

              {/* Demo Controls for seamless single-user testing */}
              <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 p-3 space-y-2">
                <p className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5" /> Interactive Demo Controls
                </p>
                {activeRide.status === 'requested' && (
                  <button
                    onClick={handleQuickMatch}
                    className="w-full rounded-xl bg-slate-950 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    Quick-Match Nearest Driver
                  </button>
                )}
                {activeRide.status === 'accepted' && (
                  <button
                    onClick={() => handleDemoStep('arriving')}
                    className="w-full rounded-xl bg-slate-950 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    Simulate: Driver Arrived
                  </button>
                )}
                {activeRide.status === 'arriving' && (
                  <button
                    onClick={() => handleDemoStep('in_progress')}
                    className="w-full rounded-xl bg-slate-950 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    Simulate: Start Trip (Live GPS)
                  </button>
                )}
                {activeRide.status === 'in_progress' && (
                  <button
                    onClick={() => handleDemoStep('completed')}
                    className="w-full rounded-xl bg-slate-950 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    Simulate: Complete Trip
                  </button>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                {activeRide.status === 'completed' && activeRide.paymentStatus !== 'paid' && (
                  <button
                    onClick={() => setShowPayModal(true)}
                    className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    Pay {formatINR(activeRide.finalFare || activeRide.estimatedFare)} via Stripe
                  </button>
                )}

                {activeRide.status === 'completed' && activeRide.paymentStatus === 'paid' && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Payment Complete • Receipt #{activeRide.payment?.receiptNumber}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {!activeRide.rating && (
                        <button
                          onClick={() => setShowRateModal(true)}
                          className="rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                        >
                          ★ Rate Driver
                        </button>
                      )}
                      <button
                        onClick={() =>
                          downloadReceiptHtml(activeRide.id, activeRide.payment?.receiptNumber)
                        }
                        className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" /> Receipt
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setActiveRide(null);
                        setDriverPos(null);
                      }}
                      className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-bold text-white hover:bg-emerald-600 cursor-pointer"
                    >
                      Book Another Ride
                    </button>
                  </div>
                )}

                {activeRide.status !== 'completed' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setShowSosModal(true)}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-red-600 py-2.5 text-xs font-extrabold text-white hover:bg-red-700 cursor-pointer"
                    >
                      <ShieldAlert className="h-4 w-4" />
                      SOS Safety
                    </button>
                    <button
                      onClick={() => setShowCancelConfirm(true)}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      <XCircle className="h-4 w-4" />
                      Cancel Ride
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Booking Form */
            <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-extrabold text-slate-950">Book a Ride</h1>
                <button
                  type="button"
                  onClick={addStop}
                  disabled={stops.length >= 4}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Stop
                </button>
              </div>

              {/* Location Pickers */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Pickup Location
                    </label>
                    <button
                      type="button"
                      onClick={() => setPickMode(pickMode === 'pickup' ? null : 'pickup')}
                      className={`text-[11px] font-bold cursor-pointer ${
                        pickMode === 'pickup' ? 'text-emerald-600 underline' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {pickMode === 'pickup' ? 'Cancel pin' : 'Pin on map'}
                    </button>
                  </div>
                  <select
                    value={locations.find((l) => l.address === pickup.address)?.id || 'custom'}
                    onChange={(e) => {
                      const loc = locations.find((l) => l.id === e.target.value);
                      if (loc) setPickup(loc);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium focus:border-emerald-500 focus:outline-none"
                  >
                    {!locations.some((l) => l.address === pickup.address) && (
                      <option value="custom">{pickup.address}</option>
                    )}
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} — {loc.address}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Multi-stop waypoints */}
                {stops.map((stop, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={locations.find((l) => l.address === stop.address)?.id || ''}
                      onChange={(e) => {
                        const loc = locations.find((l) => l.id === e.target.value);
                        if (loc) {
                          setStops((prev) => prev.map((s, i) => (i === idx ? loc : s)));
                        }
                      }}
                      className="flex-1 rounded-xl border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs font-medium"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          Stop {idx + 1}: {loc.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Drop-off Destination
                    </label>
                    <button
                      type="button"
                      onClick={() => setPickMode(pickMode === 'dropoff' ? null : 'dropoff')}
                      className={`text-[11px] font-bold cursor-pointer ${
                        pickMode === 'dropoff' ? 'text-emerald-600 underline' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {pickMode === 'dropoff' ? 'Cancel pin' : 'Pin on map'}
                    </button>
                  </div>
                  <select
                    value={locations.find((l) => l.address === dropoff.address)?.id || 'custom'}
                    onChange={(e) => {
                      const loc = locations.find((l) => l.id === e.target.value);
                      if (loc) setDropoff(loc);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium focus:border-emerald-500 focus:outline-none"
                  >
                    {!locations.some((l) => l.address === dropoff.address) && (
                      <option value="custom">{dropoff.address}</option>
                    )}
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} — {loc.address}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Ride Type Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Choose Ride Type
                  </p>
                  {selectedEstimate && (
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {selectedEstimate.distanceKm} km • {selectedEstimate.durationMin} min
                    </span>
                  )}
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-0.5">
                  {estimating && estimates.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Calculating fares...
                    </div>
                  ) : (
                    estimates.map((est) => {
                      const active = est.rideTypeId === selectedType;
                      return (
                        <button
                          key={est.rideTypeId}
                          type="button"
                          onClick={() => setSelectedType(est.rideTypeId)}
                          className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-slate-950 bg-slate-950 text-white shadow-md'
                              : 'border-slate-200 bg-white hover:border-emerald-400'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              {renderRideIcon(est.icon)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">
                                {est.name}{' '}
                                <span
                                  className={`text-[11px] font-medium ${
                                    active ? 'text-slate-300' : 'text-slate-400'
                                  }`}
                                >
                                  • {est.seats} seats
                                </span>
                              </p>
                              <p
                                className={`text-[11px] truncate ${
                                  active ? 'text-emerald-300' : 'text-slate-500'
                                }`}
                              >
                                {est.etaMin} min away • {est.tagline}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 pl-2">
                            <p className="text-base font-extrabold">{formatINR(est.totalFare)}</p>
                            {est.discountAmount > 0 && (
                              <p className={`text-[10px] font-bold ${active ? 'text-emerald-400' : 'text-emerald-600'}`}>
                                -{formatINR(est.discountAmount)}
                              </p>
                            )}
                            {est.surgeMultiplier > 1 && (
                              <p className="text-[10px] font-bold text-amber-400">
                                {est.surgeMultiplier}× demand
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Promo Code */}
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. RIDE20)"
                      className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-xs font-bold uppercase focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchEstimate(promoInput.trim())}
                    className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {promoMsg && (
                  <p className={`text-[11px] font-semibold ${appliedPromo ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {promoMsg}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {promos.slice(0, 3).map((p) => (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => {
                        setPromoInput(p.code);
                        fetchEstimate(p.code);
                      }}
                      className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                    >
                      {p.code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment method row */}
              <div className="grid grid-cols-3 gap-2">
                {(['card', 'upi', 'wallet'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedPaymentType(m)}
                    className={`rounded-xl border py-2 text-xs font-bold uppercase cursor-pointer ${
                      selectedPaymentType === m
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Confirm Book Button */}
              <button
                onClick={handleBookRide}
                disabled={booking || !selectedEstimate}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 transition-all disabled:opacity-60 cursor-pointer"
              >
                {booking ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Requesting Ride...
                  </>
                ) : (
                  <>
                    <Navigation className="h-4 w-4" />
                    Confirm {selectedEstimate?.name || 'Ride'} •{' '}
                    {selectedEstimate ? formatINR(selectedEstimate.totalFare) : ''}
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Interactive Map */}
        <div className="lg:col-span-7 xl:col-span-8 relative">
          <MapCanvas
            pickup={activeRide ? activeRide.pickup : pickup}
            dropoff={activeRide ? activeRide.dropoff : dropoff}
            stops={activeRide ? activeRide.stops : stops}
            driverLocation={driverPos}
            nearbyDrivers={activeRide ? [] : nearbyDrivers}
            onMapClick={handleMapClick}
            pickModeLabel={pickMode || undefined}
          />

          {/* Floating Quick SOS pill on map */}
          {user && (
            <button
              onClick={() => setShowSosModal(true)}
              className="absolute top-4 right-4 z-[400] flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-extrabold text-white shadow-xl hover:bg-red-700 transition-colors cursor-pointer"
            >
              <ShieldAlert className="h-4 w-4" />
              SOS
            </button>
          )}
        </div>
      </div>

      {/* Cancel confirmation modal */}
      {showCancelConfirm && activeRide && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-extrabold text-slate-950">Cancel this ride?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeRide.status === 'requested'
                ? 'No driver assigned yet — cancellation is completely free (₹0).'
                : activeRide.status === 'in_progress'
                ? 'Your trip has started. A partial cancellation fee (50%) applies.'
                : 'A small cancellation fee (₹40–₹50) may apply if your driver is already arriving.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setShowCancelConfirm(false)}
                className="rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Keep Ride
              </button>
              <button
                onClick={handleCancelRide}
                className="rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showPayModal && activeRide && (
        <PaymentModal
          ride={activeRide}
          paymentMethods={paymentMethods}
          onClose={() => setShowPayModal(false)}
          onSuccess={(updated) => {
            setActiveRide(updated);
            setShowPayModal(false);
            setShowRateModal(true);
            addToast({ title: 'Payment received! Receipt ready.', type: 'success' });
          }}
        />
      )}

      {showRateModal && activeRide && (
        <RatingModal
          ride={activeRide}
          onClose={() => setShowRateModal(false)}
          onSuccess={(updated) => {
            setActiveRide(updated);
            setShowRateModal(false);
            addToast({ title: 'Thanks for rating your driver!', type: 'success' });
          }}
        />
      )}

      {showSosModal && (
        <SosModal
          rideId={activeRide?.id}
          lat={driverPos?.lat || pickup.lat}
          lng={driverPos?.lng || pickup.lng}
          locationLabel={activeRide ? activeRide.pickup.address : pickup.address}
          emergencyContact={
            user?.emergencyContactName
              ? `${user.emergencyContactName} (${user.emergencyContactPhone})`
              : undefined
          }
          onClose={() => setShowSosModal(false)}
        />
      )}
    </div>
  );
}
