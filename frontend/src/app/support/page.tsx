'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch } from '@/lib/api';
import type { SupportTicket } from '@/lib/types';

const CATEGORIES = [
  'Payment Issue',
  'Lost Item',
  'Receipt & Billing',
  'Safety Concern',
  'Driver Feedback',
  'App Bug',
];

export default function SupportPage() {
  const { user, addToast } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [sosAlerts, setSosAlerts] = useState<any[]>([]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [rideId, setRideId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const t = await apiFetch<{ tickets: SupportTicket[] }>('/api/meta/support/tickets');
      setTickets(t.tickets || []);
      const s = await apiFetch<{ alerts: any[] }>('/api/meta/sos');
      setSosAlerts(s.alerts || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <HelpCircle className="h-10 w-10 text-slate-400 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-950">Help & Support Center</h1>
        <p className="text-sm text-slate-600">
          Sign in to report issues, track support tickets, or reply as Admin.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/meta/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ category, subject, description, rideId: rideId || null }),
      });
      setSubject('');
      setDescription('');
      setRideId('');
      await loadData();
      addToast({ title: 'Support ticket submitted!', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminReply = async (ticketId: string) => {
    const msg = replyDrafts[ticketId];
    if (!msg?.trim()) return;
    try {
      await apiFetch(`/api/meta/support/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'resolved', adminResponse: msg }),
      });
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      await loadData();
      addToast({ title: 'Reply sent & ticket resolved', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
          Help Center & Support
        </h1>
        <p className="text-sm text-slate-500">
          {user.role === 'admin'
            ? 'Admin Desk — Review customer support tickets and monitor SOS safety alerts.'
            : 'Report payment issues, lost items, safety concerns, or ask our team anything.'}
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Submit Ticket Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-emerald-500" />
            Submit a Support Ticket
          </h2>

          <div>
            <label className="text-xs font-bold text-slate-600">Issue Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Subject</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Ride ID (Optional)</label>
            <input
              value={rideId}
              onChange={(e) => setRideId(e.target.value)}
              placeholder="e.g. ride_demo_1"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Description</label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share details so we can resolve this quickly..."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3 text-sm font-bold text-white hover:bg-emerald-600 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        {/* Tickets List + SOS Alerts */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-extrabold text-slate-950">
              {user.role === 'admin' ? `All Tickets (${tickets.length})` : `My Tickets (${tickets.length})`}
            </h2>

            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No tickets yet.</p>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-slate-200 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            t.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {t.status}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">{t.category}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">{t.id}</span>
                    </div>

                    <p className="text-sm font-bold text-slate-950">{t.subject}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{t.description}</p>

                    {t.adminResponse && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                        <p className="font-bold flex items-center gap-1 text-emerald-700 mb-0.5">
                          <CheckCircle2 className="h-3.5 w-3.5" /> RideFlow Support Response
                        </p>
                        {t.adminResponse}
                      </div>
                    )}

                    {user.role === 'admin' && t.status !== 'resolved' && (
                      <div className="flex gap-2 pt-1">
                        <input
                          value={replyDrafts[t.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          placeholder="Type admin resolution response..."
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                        <button
                          onClick={() => handleAdminReply(t.id)}
                          className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {sosAlerts.length > 0 && (
            <div className="rounded-3xl bg-red-50 border border-red-200 p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-red-900 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                Recent SOS Safety Logs ({sosAlerts.length})
              </h2>
              <div className="space-y-2">
                {sosAlerts.slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-white border border-red-200 p-3 text-xs flex justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-red-900">{a.location_label || 'Live GPS Shared'}</p>
                      <p className="text-slate-600">{a.message}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Coords: {Number(a.lat).toFixed(4)}, {Number(a.lng).toFixed(4)} • Notified:{' '}
                        {a.contacts_notified}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-red-600 shrink-0">{a.id}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
