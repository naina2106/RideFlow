'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, PhoneCall, ShieldAlert, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface SosModalProps {
  rideId?: string | null;
  lat: number;
  lng: number;
  locationLabel: string;
  emergencyContact?: string;
  onClose: () => void;
}

export default function SosModal({
  rideId,
  lat,
  lng,
  locationLabel,
  emergencyContact,
  onClose,
}: SosModalProps) {
  const [message, setMessage] = useState('Please track my ride immediately — I need assistance.');
  const [sending, setSending] = useState(false);
  const [sentAlert, setSentAlert] = useState<any>(null);

  const handleTrigger = async () => {
    setSending(true);
    try {
      const data = await apiFetch('/api/meta/sos', {
        method: 'POST',
        body: JSON.stringify({ rideId, lat, lng, locationLabel, message }),
      });
      setSentAlert(data.alert);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-red-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-red-200">
        <div className="flex items-center justify-between bg-red-600 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-6 w-6" />
            <div>
              <h3 className="text-base font-extrabold">Emergency SOS</h3>
              <p className="text-xs text-red-100">24×7 RideFlow Safety Command</p>
            </div>
          </div>
          <button onClick={onClose} className="text-red-100 hover:text-white cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {sentAlert ? (
            <div className="text-center space-y-3 py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h4 className="text-lg font-extrabold text-slate-950">SOS Alert Dispatched</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Your live GPS ({sentAlert.lat.toFixed(4)}, {sentAlert.lng.toFixed(4)}) has been
                shared with <strong>{sentAlert.contactsNotified}</strong> and the RideFlow Safety
                Desk.
              </p>
              <p className="text-[11px] font-mono bg-slate-100 rounded-xl py-2 px-3 text-slate-600">
                Alert ID: {sentAlert.id}
              </p>
              <button
                onClick={onClose}
                className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs text-red-900 space-y-1">
                  <p className="font-bold">Live GPS Location Ready</p>
                  <p>
                    {locationLabel} ({lat.toFixed(4)}, {lng.toFixed(4)})
                  </p>
                  <p className="text-red-700">
                    Will alert: <strong>{emergencyContact || 'RideFlow 24×7 Safety Desk'}</strong>
                  </p>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">Emergency Note</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-xs focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <a
                  href="tel:112"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 font-bold text-slate-800 hover:bg-slate-50"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-red-600" />
                  Call 112 (Emergency)
                </a>
                <a
                  href="tel:100"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 font-bold text-slate-800 hover:bg-slate-50"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-slate-700" />
                  Call 100 (Police)
                </a>
              </div>

              <button
                onClick={handleTrigger}
                disabled={sending}
                className="w-full rounded-2xl bg-red-600 py-3.5 text-sm font-extrabold text-white hover:bg-red-700 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {sending ? 'Sending SOS Alert...' : 'Send Emergency SOS Now'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
