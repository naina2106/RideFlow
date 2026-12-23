'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Clock,
  Download,
  ExternalLink,
  Receipt,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import {
  apiFetch,
  downloadReceiptHtml,
  formatINR,
  openPrintableReceipt,
} from '@/lib/api';
import PaymentModal from '@/components/PaymentModal';
import RatingModal from '@/components/RatingModal';
import type { Ride } from '@/lib/types';

export default function HistoryPage() {
  const { user, paymentMethods, addToast } = useAuth();
  const [rides, setRides] = useState<Ride[]>([]);
  const [filter, setFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [loading, setLoading] = useState(true);
  const [selectedReceiptRide, setSelectedReceiptRide] = useState<Ride | null>(null);
  const [payRide, setPayRide] = useState<Ride | null>(null);
  const [rateRide, setRateRide] = useState<Ride | null>(null);

  const loadRides = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ rides: Ride[] }>('/api/rides');
      setRides(data.rides || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRides();
  }, [loadRides]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <Clock className="h-10 w-10 text-slate-400 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-950">Ride History & Receipts</h1>
        <p className="text-sm text-slate-600">Sign in to view your past trips and download receipts.</p>
        <Link
          href="/auth"
          className="inline-flex rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-600"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const filtered = rides.filter((r) => {
    if (filter === 'completed') return r.status === 'completed';
    if (filter === 'cancelled') return r.status === 'cancelled';
    return true;
  });

  const totalSpent = rides
    .filter((r) => r.paymentStatus === 'paid')
    .reduce((sum, r) => sum + Number(r.finalFare || 0), 0);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
            Ride History & Receipts
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {rides.length} total rides • {formatINR(totalSpent)} total volume
          </p>
        </div>

        <div className="flex rounded-full bg-white border border-slate-200 p-1">
          {(['all', 'completed', 'cancelled'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                filter === f ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white p-12 text-center text-sm text-slate-500 border border-slate-200">
          Loading rides...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl bg-white p-12 text-center space-y-3 border border-slate-200">
          <Receipt className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No rides found</p>
          <Link
            href="/rider"
            className="inline-flex rounded-full bg-emerald-500 px-5 py-2 text-xs font-extrabold text-slate-950"
          >
            Book Your First Ride
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-emerald-300 transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.status === 'cancelled'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {r.status.replace('_', ' ')}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {r.rideTypeName} • {new Date(r.completedAt || r.createdAt).toLocaleString()}
                    </span>
                    {r.payment?.receiptNumber && (
                      <span className="font-mono text-[10px] bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                        #{r.payment.receiptNumber}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-slate-950 truncate">
                    {r.pickup.address} → {r.dropoff.address}
                  </p>

                  <p className="text-xs text-slate-500">
                    {r.distanceKm} km • {r.durationMin} min
                    {r.stops.length > 0 ? ` • ${r.stops.length} stop(s)` : ''}
                    {r.driver ? ` • Driver: ${r.driver.name} (${r.driver.plateNumber})` : ''}
                  </p>
                </div>

                <div className="text-right shrink-0 space-y-2">
                  <p className="text-xl font-extrabold text-slate-950">
                    {formatINR(r.finalFare || r.estimatedFare)}
                  </p>
                  <p
                    className={`text-[10px] font-bold uppercase ${
                      r.paymentStatus === 'paid'
                        ? 'text-emerald-600'
                        : r.paymentStatus === 'waived'
                        ? 'text-slate-400'
                        : 'text-amber-600'
                    }`}
                  >
                    Payment: {r.paymentStatus}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  {r.rating ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      Rated {r.rating.stars}/5
                    </span>
                  ) : r.status === 'completed' && user.role !== 'driver' && r.driver ? (
                    <button
                      onClick={() => setRateRide(r)}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-900 hover:bg-amber-200 cursor-pointer"
                    >
                      ★ Rate Driver
                    </button>
                  ) : null}

                  {r.status === 'completed' && r.paymentStatus === 'pending' && user.role !== 'driver' && (
                    <button
                      onClick={() => setPayRide(r)}
                      className="rounded-full bg-emerald-500 px-3 py-1 font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      Pay Now
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedReceiptRide(r)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    View Receipt
                  </button>
                  <button
                    onClick={() =>
                      downloadReceiptHtml(r.id, r.payment?.receiptNumber).catch(() =>
                        addToast({ title: 'Could not download receipt', type: 'error' })
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Receipt Modal */}
      {selectedReceiptRide && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-950">RideFlow Receipt</h3>
                <p className="text-xs text-slate-500 font-mono">
                  #{selectedReceiptRide.payment?.receiptNumber || selectedReceiptRide.id}
                </p>
              </div>
              <button
                onClick={() => setSelectedReceiptRide(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs rounded-2xl bg-slate-50 p-4 border border-slate-200/70">
              <p><strong>From:</strong> {selectedReceiptRide.pickup.address}</p>
              {selectedReceiptRide.stops.map((s, i) => (
                <p key={i}><strong>Stop {i + 1}:</strong> {s.address}</p>
              ))}
              <p><strong>To:</strong> {selectedReceiptRide.dropoff.address}</p>
              <p className="text-slate-500 pt-1">
                {selectedReceiptRide.distanceKm} km • {selectedReceiptRide.durationMin} min •{' '}
                {selectedReceiptRide.rideTypeName}
              </p>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Base Fare</span>
                <span>{formatINR(selectedReceiptRide.baseFare)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Distance & Time</span>
                <span>{formatINR(selectedReceiptRide.distanceFare)}</span>
              </div>
              {selectedReceiptRide.stopsFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Multi-Stop Fee</span>
                  <span>{formatINR(selectedReceiptRide.stopsFee)}</span>
                </div>
              )}
              {selectedReceiptRide.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Promo ({selectedReceiptRide.promoCode})</span>
                  <span>-{formatINR(selectedReceiptRide.discountAmount)}</span>
                </div>
              )}
              {selectedReceiptRide.cancellationFee > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Cancellation Fee</span>
                  <span>{formatINR(selectedReceiptRide.cancellationFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-900 pt-2 text-base font-extrabold text-slate-950">
                <span>Total ({(selectedReceiptRide.payment?.method || selectedReceiptRide.paymentMethodType).toUpperCase()})</span>
                <span>{formatINR(selectedReceiptRide.finalFare || selectedReceiptRide.estimatedFare)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => openPrintableReceipt(selectedReceiptRide.id)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Print / PDF
              </button>
              <button
                onClick={() =>
                  downloadReceiptHtml(
                    selectedReceiptRide.id,
                    selectedReceiptRide.payment?.receiptNumber
                  )
                }
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 py-2.5 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Save HTML
              </button>
            </div>
          </div>
        </div>
      )}

      {payRide && (
        <PaymentModal
          ride={payRide}
          paymentMethods={paymentMethods}
          onClose={() => setPayRide(null)}
          onSuccess={() => {
            setPayRide(null);
            loadRides();
            addToast({ title: 'Payment completed!', type: 'success' });
          }}
        />
      )}

      {rateRide && (
        <RatingModal
          ride={rateRide}
          onClose={() => setRateRide(null)}
          onSuccess={() => {
            setRateRide(null);
            loadRides();
            addToast({ title: 'Rating submitted!', type: 'success' });
          }}
        />
      )}
    </div>
  );
}
