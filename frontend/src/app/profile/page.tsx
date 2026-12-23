'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  Plus,
  Shield,
  Smartphone,
  Trash2,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch } from '@/lib/api';

const AVATAR_SEEDS = ['Aarav', 'Riya', 'Vikram', 'Ananya', 'Kabir', 'Neha', 'Dev', 'Sara'];

export default function ProfilePage() {
  const { user, paymentMethods, refreshUser, addToast } = useAuth();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [saving, setSaving] = useState(false);

  const [pmType, setPmType] = useState<'card' | 'upi' | 'wallet'>('card');
  const [cardNumber, setCardNumber] = useState('');
  const [brand, setBrand] = useState('Visa');
  const [upiId, setUpiId] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setAvatarUrl(user.avatarUrl || '');
    setEmergencyContactName(user.emergencyContactName || '');
    setEmergencyContactPhone(user.emergencyContactPhone || '');
    if (user.driverProfile) {
      setVehicleMake(user.driverProfile.vehicleMake || '');
      setVehicleModel(user.driverProfile.vehicleModel || '');
      setPlateNumber(user.driverProfile.plateNumber || '');
    }
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <UserIcon className="h-10 w-10 text-slate-400 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-950">Profile & Payment Methods</h1>
        <p className="text-sm text-slate-600">Sign in to manage your personal details and saved cards.</p>
        <Link
          href="/auth"
          className="inline-flex rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          phone,
          avatarUrl,
          emergencyContactName,
          emergencyContactPhone,
          ...(user.role === 'driver' ? { vehicleMake, vehicleModel, plateNumber } : {}),
        }),
      });
      await refreshUser();
      addToast({ title: 'Profile saved!', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddPM = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/profile/payment-methods', {
        method: 'POST',
        body: JSON.stringify({ type: pmType, cardNumber, brand, upiId }),
      });
      setCardNumber('');
      setUpiId('');
      await refreshUser();
      addToast({ title: 'Payment method added', type: 'success' });
    } catch (err: any) {
      addToast({ title: err.message, type: 'error' });
    }
  };

  const handleDeletePM = async (id: string) => {
    await apiFetch(`/api/profile/payment-methods/${id}`, { method: 'DELETE' });
    await refreshUser();
    addToast({ title: 'Payment method removed', type: 'info' });
  };

  const handleSetDefault = async (id: string) => {
    await apiFetch(`/api/profile/payment-methods/${id}/default`, { method: 'PATCH' });
    await refreshUser();
    addToast({ title: 'Default payment updated', type: 'success' });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">Profile & Settings</h1>
        <p className="text-sm text-slate-500">Manage personal info, SOS contact, and saved payment methods.</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Personal Details Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center gap-4">
            <img
              src={avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(user.name)}`}
              alt={user.name}
              className="h-16 w-16 rounded-full bg-slate-100 border-2 border-emerald-500"
            />
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-slate-950">Choose Avatar</p>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_SEEDS.map((seed) => {
                  const url = `https://api.dicebear.com/9.x/avataaars/svg?seed=${seed}`;
                  return (
                    <button
                      key={seed}
                      type="button"
                      onClick={() => setAvatarUrl(url)}
                      className={`h-8 w-8 rounded-full overflow-hidden border-2 cursor-pointer ${
                        avatarUrl === url ? 'border-emerald-500 scale-110' : 'border-slate-200'
                      }`}
                    >
                      <img src={url} alt={seed} className="h-full w-full" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-600">Full Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Email Address</label>
            <input
              disabled
              value={user.email}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>

          {/* Emergency SOS Contact */}
          <div className="rounded-2xl bg-red-50/60 border border-red-200 p-4 space-y-3">
            <p className="text-xs font-extrabold text-red-900 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-red-600" />
              Emergency SOS Contact
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Contact Name"
                className="rounded-xl border border-red-200 bg-white px-3 py-2 text-xs"
              />
              <input
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="+91 98765 11122"
                className="rounded-xl border border-red-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          {user.role === 'driver' && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <p className="text-xs font-extrabold text-slate-900">Vehicle Information</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={vehicleMake}
                  onChange={(e) => setVehicleMake(e.target.value)}
                  placeholder="Make"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Model"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="Plate #"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-2xl bg-slate-950 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Payment Methods Panel */}
        <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-extrabold text-slate-950">Saved Payment Methods</h2>

          <div className="space-y-2.5">
            {paymentMethods.map((pm) => (
              <div
                key={pm.id}
                className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                  pm.isDefault ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400 shrink-0">
                    {pm.type === 'card' ? (
                      <CreditCard className="h-4 w-4" />
                    ) : pm.type === 'upi' ? (
                      <Smartphone className="h-4 w-4" />
                    ) : (
                      <Wallet className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-950 truncate">{pm.label}</p>
                    <p className="text-[10px] text-slate-500 uppercase">{pm.type}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {pm.isDefault ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Default
                    </span>
                  ) : (
                    <button
                      onClick={() => handleSetDefault(pm.id)}
                      className="text-[10px] font-bold text-slate-500 hover:text-slate-950 px-2 py-1 cursor-pointer"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    onClick={() => handleDeletePM(pm.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add New PM */}
          <form onSubmit={handleAddPM} className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1">
              <Plus className="h-3.5 w-3.5 text-emerald-600" /> Add Payment Method
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['card', 'upi', 'wallet'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPmType(t)}
                  className={`rounded-lg py-1.5 text-[11px] font-bold uppercase border cursor-pointer ${
                    pmType === t ? 'bg-slate-950 text-white border-slate-950' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {pmType === 'card' && (
              <div className="space-y-2">
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option>Visa</option>
                  <option>Mastercard</option>
                  <option>RuPay</option>
                  <option>Amex</option>
                </select>
                <input
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="Card number (e.g. 4242 1234 5678 9012)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            )}

            {pmType === 'upi' && (
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Add Method
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
