'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Car, Shield, User as UserIcon, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';

export default function AuthPage() {
  const router = useRouter();
  const { login, register, addToast } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'rider' | 'driver'>('rider');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleMake, setVehicleMake] = useState('Hyundai');
  const [vehicleModel, setVehicleModel] = useState('i20');
  const [plateNumber, setPlateNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({
              name,
              email,
              phone,
              password,
              role,
              ...(role === 'driver' ? { vehicleMake, vehicleModel, plateNumber } : {}),
            });
      addToast({ title: `Welcome, ${user.name}!`, type: 'success' });
      router.push(user.role === 'driver' ? '/driver' : user.role === 'admin' ? '/support' : '/rider');
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string, target: string, label: string) => {
    setError('');
    setLoading(true);
    try {
      await login(demoEmail, 'password123');
      addToast({ title: `Signed in as ${label}`, type: 'success' });
      router.push(target);
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
      <div className="grid lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-xl">
        {/* Left panel: Demo quick access */}
        <div className="lg:col-span-5 bg-slate-950 p-8 text-white flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-400">
              JWT Auth • Clerk/Supabase Ready
            </span>
            <h1 className="text-3xl font-extrabold leading-tight">
              Ride or drive with a single click.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Create your own rider or driver account, or jump right in using any pre-seeded demo
              profile (password: <code className="text-emerald-400">password123</code>).
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Instant Demo Accounts
            </p>
            <button
              onClick={() => quickLogin('rider@rideflow.app', '/rider', 'Demo Rider (Aarav)')}
              disabled={loading}
              className="flex w-full items-center justify-between rounded-2xl bg-white/10 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 p-4 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Aarav Sharma (Rider)</p>
                  <p className="text-xs text-slate-400">rider@rideflow.app</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-emerald-400" />
            </button>

            <button
              onClick={() => quickLogin('driver@rideflow.app', '/driver', 'Demo Driver (Vikram)')}
              disabled={loading}
              className="flex w-full items-center justify-between rounded-2xl bg-white/10 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 p-4 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                  <Car className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Vikram Patel (Driver)</p>
                  <p className="text-xs text-slate-400">driver@rideflow.app</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-sky-400" />
            </button>

            <button
              onClick={() => quickLogin('admin@rideflow.app', '/support', 'Admin Support (Maya)')}
              disabled={loading}
              className="flex w-full items-center justify-between rounded-2xl bg-white/10 hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/50 p-4 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Maya Krishnan (Admin)</p>
                  <p className="text-xs text-slate-400">admin@rideflow.app</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-amber-400" />
            </button>
          </div>
        </div>

        {/* Right panel: Auth Form */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          <div className="flex rounded-full bg-slate-100 p-1 mb-6 max-w-xs">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 rounded-full py-2 text-sm font-bold transition-all cursor-pointer ${
                mode === 'login' ? 'bg-slate-950 text-white shadow' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 rounded-full py-2 text-sm font-bold transition-all cursor-pointer ${
                mode === 'register' ? 'bg-slate-950 text-white shadow' : 'text-slate-600'
              }`}
            >
              Sign Up
            </button>
          </div>

          <h2 className="text-2xl font-extrabold text-slate-950">
            {mode === 'login' ? 'Welcome back' : 'Create your RideFlow account'}
          </h2>
          <p className="text-sm text-slate-500 mt-1 mb-6">
            {mode === 'login'
              ? 'Enter your credentials to continue.'
              : 'Choose whether you want to book rides or drive.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('rider')}
                    className={`rounded-2xl border p-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer ${
                      role === 'rider'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <UserIcon className="h-4 w-4" />
                    I’m a Rider
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('driver')}
                    className={`rounded-2xl border p-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer ${
                      role === 'driver'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Car className="h-4 w-4" />
                    I’m a Driver
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-600">Full Name</label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Riya Mehta"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">Phone Number</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 00000"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-bold text-slate-600">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {mode === 'register' && role === 'driver' && (
              <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-slate-50 p-3.5 border border-slate-200">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Make</label>
                  <input
                    value={vehicleMake}
                    onChange={(e) => setVehicleMake(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Model</label>
                  <input
                    value={vehicleModel}
                    onChange={(e) => setVehicleModel(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Plate #</label>
                  <input
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder="KA 01 XX 1234"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3.5 text-sm font-bold text-white hover:bg-emerald-600 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Sign In' : `Create ${role === 'driver' ? 'Driver' : 'Rider'} Account`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
