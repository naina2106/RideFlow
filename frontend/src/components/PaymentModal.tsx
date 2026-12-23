'use client';

import React, { useState } from 'react';
import { CreditCard, Lock, Smartphone, Wallet, X, CheckCircle2, Loader2 } from 'lucide-react';
import { apiFetch, formatINR } from '@/lib/api';
import type { Ride, PaymentMethod } from '@/lib/types';

interface PaymentModalProps {
  ride: Ride;
  paymentMethods: PaymentMethod[];
  onClose: () => void;
  onSuccess: (updatedRide: Ride) => void;
}

export default function PaymentModal({
  ride,
  paymentMethods,
  onClose,
  onSuccess,
}: PaymentModalProps) {
  const [method, setMethod] = useState<'card' | 'upi' | 'wallet'>(
    (ride.paymentMethodType as 'card' | 'upi' | 'wallet') || 'card'
  );
  const [tip, setTip] = useState(0);
  const [cardNumber, setCardNumber] = useState('4242 •••• •••• 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvc, setCvc] = useState('424');
  const [upiId, setUpiId] = useState(
    paymentMethods.find((p) => p.type === 'upi')?.upiId || 'aarav@okhdfcbank'
  );
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const totalAmount = Math.round(Number(ride.finalFare || ride.estimatedFare) + tip);

  const handlePay = async () => {
    setError('');
    setProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${ride.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          method,
          cardLast4: cardNumber.replace(/\D/g, '').slice(-4) || '4242',
          upiId,
          tip,
        }),
      });
      onSuccess(data.ride);
    } catch (err: any) {
      setError(err.message || 'Payment failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-950 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Stripe Secure Checkout</h3>
              <p className="text-[11px] text-slate-400">Simulated demo mode (zero real charge)</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Fare summary */}
          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Trip Fare ({ride.rideTypeName})</span>
              <span>{formatINR(ride.baseFare + ride.distanceFare + ride.stopsFee)}</span>
            </div>
            {ride.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 font-medium">
                <span>Promo ({ride.promoCode})</span>
                <span>-{formatINR(ride.discountAmount)}</span>
              </div>
            )}
            {tip > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Driver Tip</span>
                <span>{formatINR(tip)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-950">
              <span>Total Due</span>
              <span>{formatINR(totalAmount)}</span>
            </div>
          </div>

          {/* Tip Driver */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Add a Tip for {ride.driver?.name?.split(' ')[0] || 'your driver'}
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[0, 20, 50, 100].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTip(amt)}
                  className={`rounded-xl py-2 text-xs font-bold border transition-all cursor-pointer ${
                    tip === amt
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  {amt === 0 ? 'None' : `₹${amt}`}
                </button>
              ))}
            </div>
          </div>

          {/* Method Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'card', label: 'Card', icon: CreditCard },
              { id: 'upi', label: 'UPI', icon: Smartphone },
              { id: 'wallet', label: 'Wallet', icon: Wallet },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id as 'card' | 'upi' | 'wallet')}
                  className={`flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-bold transition-all cursor-pointer ${
                    method === m.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Method fields */}
          {method === 'card' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Card Number</label>
                <input
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Expiry</label>
                  <input
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">CVC</label>
                  <input
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {method === 'upi' && (
            <div>
              <label className="text-xs font-semibold text-slate-600">UPI ID / VPA</label>
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okhdfcbank"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {method === 'wallet' && (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div className="text-xs text-emerald-900">
                <p className="font-bold">RideFlow Wallet Selected</p>
                <p className="text-emerald-700 mt-0.5">Instant zero-fee checkout using wallet balance.</p>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
              {error}
            </p>
          )}

          <button
            onClick={handlePay}
            disabled={processing}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing via Stripe...
              </>
            ) : (
              <>Pay {formatINR(totalAmount)} Securely</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
