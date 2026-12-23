'use client';

import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { Ride } from '@/lib/types';

interface RatingModalProps {
  ride: Ride;
  onClose: () => void;
  onSuccess: (updatedRide: Ride) => void;
}

const QUICK_TAGS = ['Clean Car', 'Punctual', 'Smooth Driving', 'Polite', 'Great Route', 'Good Music'];

export default function RatingModal({ ride, onClose, onSuccess }: RatingModalProps) {
  const [stars, setStars] = useState(5);
  const [hover, setHover] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Clean Car', 'Punctual']);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError('');
    try {
      const data = await apiFetch<{ ride: Ride }>(`/api/rides/${ride.id}/rating`, {
        method: 'POST',
        body: JSON.stringify({ stars, comment, tags: selectedTags }),
      });
      onSuccess(data.ride);
    } catch (err: any) {
      setError(err.message || 'Could not submit rating');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-extrabold text-slate-950">Rate Your Ride</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              How was your trip with {ride.driver?.name || 'your driver'}?
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        {ride.driver && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 border border-slate-200/70">
            <img
              src={
                ride.driver.avatarUrl ||
                `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(ride.driver.name)}`
              }
              alt={ride.driver.name}
              className="h-11 w-11 rounded-full bg-white border border-slate-200"
            />
            <div>
              <p className="text-sm font-bold text-slate-950">{ride.driver.name}</p>
              <p className="text-xs text-slate-500">
                {ride.driver.vehicleMake} {ride.driver.vehicleModel} • {ride.driver.plateNumber}
              </p>
            </div>
          </div>
        )}

        {/* Stars */}
        <div className="my-5 flex items-center justify-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setStars(n)}
              className="transition-transform hover:scale-110 cursor-pointer"
            >
              <Star
                className={`h-9 w-9 ${
                  n <= (hover || stars)
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Compliment tags */}
        <div className="flex flex-wrap gap-2 justify-center mb-4">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                selectedTags.includes(tag)
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
          placeholder="Leave optional feedback about the driver or vehicle..."
          className="w-full rounded-2xl border border-slate-300 p-3 text-sm focus:border-emerald-500 focus:outline-none"
        />

        {error && (
          <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
            {error}
          </p>
        )}

        <button
          onClick={handleSubmit}
          disabled={saving}
          className="mt-4 w-full rounded-2xl bg-slate-950 py-3 text-sm font-bold text-white hover:bg-emerald-600 transition-colors disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Submitting...' : 'Submit Rating'}
        </button>
      </div>
    </div>
  );
}
