const express = require('express');
const { getDb } = require('../db/database');
const { requireAuth, requireRole } = require('../utils/auth');

const router = express.Router();

// GET /api/drivers - list online/nearby drivers with ratings
router.get('/', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT u.id, u.name, u.avatar_url, dp.*
      FROM users u
      JOIN driver_profiles dp ON dp.user_id = u.id
      WHERE u.role = 'driver'
      ORDER BY dp.is_online DESC, dp.rating_avg DESC
    `)
    .all();

  const drivers = rows.map((r) => ({
    id: r.id,
    name: r.name,
    avatarUrl: r.avatar_url,
    vehicleMake: r.vehicle_make,
    vehicleModel: r.vehicle_model,
    vehicleColor: r.vehicle_color,
    plateNumber: r.plate_number,
    vehicleType: r.vehicle_type,
    isOnline: Boolean(r.is_online),
    currentLat: Number(r.current_lat),
    currentLng: Number(r.current_lng),
    ratingAvg: Number(r.rating_avg),
    ratingCount: Number(r.rating_count),
    totalTrips: Number(r.total_trips),
  }));

  return res.json({ drivers });
});

// GET /api/drivers/me/earnings
router.get('/me/earnings', requireAuth, requireRole('driver', 'admin'), (req, res) => {
  const db = getDb();
  const profile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id);
  const completedRides = db
    .prepare(`
      SELECT id, final_fare, completed_at, pickup_address, dropoff_address, distance_km, ride_type
      FROM rides
      WHERE driver_id = ? AND status = 'completed'
      ORDER BY completed_at DESC
    `)
    .all(req.user.id);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayEarnings = completedRides
    .filter((r) => (r.completed_at || '').startsWith(todayStr))
    .reduce((sum, r) => sum + Number(r.final_fare || 0) * 0.85, 0);

  const recentRatings = db
    .prepare(`
      SELECT r.id, r.stars, r.comment, r.tags_json, r.created_at, u.name as rider_name
      FROM ratings r
      JOIN users u ON u.id = r.rider_id
      WHERE r.driver_id = ?
      ORDER BY r.created_at DESC
      LIMIT 10
    `)
    .all(req.user.id)
    .map((rat) => ({
      id: rat.id,
      stars: Number(rat.stars),
      comment: rat.comment,
      tags: (() => {
        try {
          return JSON.parse(rat.tags_json || '[]');
        } catch {
          return [];
        }
      })(),
      riderName: rat.rider_name,
      createdAt: rat.created_at,
    }));

  return res.json({
    earnings: {
      totalEarnings: Number(profile?.total_earnings || 0),
      todayEarnings: Math.round(todayEarnings),
      driverSharePercent: 85,
      totalTrips: Number(profile?.total_trips || completedRides.length),
      ratingAvg: Number(profile?.rating_avg || 4.8),
      ratingCount: Number(profile?.rating_count || recentRatings.length),
      isOnline: Boolean(profile?.is_online),
      recentRatings,
    },
  });
});

// PATCH /api/drivers/me/status - Toggle online/offline or update GPS
router.patch('/me/status', requireAuth, requireRole('driver', 'admin'), (req, res) => {
  const { isOnline, lat, lng } = req.body || {};
  const db = getDb();

  let profile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) {
    return res.status(404).json({ error: 'Driver profile not found' });
  }

  db.prepare(`
    UPDATE driver_profiles
    SET is_online = COALESCE(?, is_online),
        current_lat = COALESCE(?, current_lat),
        current_lng = COALESCE(?, current_lng)
    WHERE user_id = ?
  `).run(
    typeof isOnline === 'boolean' ? (isOnline ? 1 : 0) : null,
    typeof lat === 'number' ? lat : null,
    typeof lng === 'number' ? lng : null,
    req.user.id
  );

  profile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id);
  const io = req.app.get('io');
  if (io) {
    io.emit('driver:presence', {
      driverId: req.user.id,
      isOnline: Boolean(profile.is_online),
      lat: Number(profile.current_lat),
      lng: Number(profile.current_lng),
    });
  }

  return res.json({
    isOnline: Boolean(profile.is_online),
    currentLat: Number(profile.current_lat),
    currentLng: Number(profile.current_lng),
  });
});

module.exports = router;
