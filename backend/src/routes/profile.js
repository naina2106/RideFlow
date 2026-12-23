const express = require('express');
const crypto = require('crypto');
const { getDb } = require('../db/database');
const { requireAuth, sanitizeUser, signToken } = require('../utils/auth');

const router = express.Router();

// GET /api/profile
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const driverProfile =
    req.user.role === 'driver'
      ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id)
      : null;
  const paymentMethods = db
    .prepare('SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user.id)
    .map((pm) => ({
      id: pm.id,
      type: pm.type,
      label: pm.label,
      brand: pm.brand,
      last4: pm.last4,
      upiId: pm.upi_id,
      isDefault: Boolean(pm.is_default),
      createdAt: pm.created_at,
    }));

  return res.json({ user: sanitizeUser(req.user, driverProfile), paymentMethods });
});

// PUT /api/profile
router.put('/', requireAuth, (req, res) => {
  try {
    const {
      name,
      phone,
      avatarUrl,
      emergencyContactName,
      emergencyContactPhone,
      vehicleMake,
      vehicleModel,
      vehicleColor,
      plateNumber,
      vehicleType,
    } = req.body || {};

    const db = getDb();
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE users
      SET name = COALESCE(?, name),
          phone = COALESCE(?, phone),
          avatar_url = COALESCE(?, avatar_url),
          emergency_contact_name = COALESCE(?, emergency_contact_name),
          emergency_contact_phone = COALESCE(?, emergency_contact_phone),
          updated_at = ?
      WHERE id = ?
    `).run(
      name !== undefined ? String(name).trim() : null,
      phone !== undefined ? String(phone).trim() : null,
      avatarUrl !== undefined ? String(avatarUrl).trim() : null,
      emergencyContactName !== undefined ? String(emergencyContactName).trim() : null,
      emergencyContactPhone !== undefined ? String(emergencyContactPhone).trim() : null,
      now,
      req.user.id
    );

    if (req.user.role === 'driver') {
      db.prepare(`
        UPDATE driver_profiles
        SET vehicle_make = COALESCE(?, vehicle_make),
            vehicle_model = COALESCE(?, vehicle_model),
            vehicle_color = COALESCE(?, vehicle_color),
            plate_number = COALESCE(?, plate_number),
            vehicle_type = COALESCE(?, vehicle_type)
        WHERE user_id = ?
      `).run(
        vehicleMake !== undefined ? String(vehicleMake).trim() : null,
        vehicleModel !== undefined ? String(vehicleModel).trim() : null,
        vehicleColor !== undefined ? String(vehicleColor).trim() : null,
        plateNumber !== undefined ? String(plateNumber).trim() : null,
        vehicleType !== undefined ? String(vehicleType).trim() : null,
        req.user.id
      );
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const driverProfile =
      updated.role === 'driver'
        ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(updated.id)
        : null;

    return res.json({ user: sanitizeUser(updated, driverProfile) });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

// POST /api/profile/role - Demo helper to switch between rider and driver modes
router.post('/role', requireAuth, (req, res) => {
  const { role } = req.body || {};
  if (!['rider', 'driver'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(role, now, req.user.id);

  let driverProfile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id);
  if (role === 'driver' && !driverProfile) {
    db.prepare(`
      INSERT INTO driver_profiles (user_id, vehicle_make, vehicle_model, vehicle_color, plate_number, vehicle_type, is_online, current_lat, current_lng, rating_avg, rating_count, total_earnings, total_trips)
      VALUES (?, 'Honda', 'Amaze', 'Lunar Silver', ?, 'comfort', 1, 12.9716, 77.6002, 4.9, 12, 4850, 14)
    `).run(req.user.id, `KA 02 RF ${Math.floor(1000 + Math.random() * 8999)}`);
    driverProfile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const token = signToken(updated);
  return res.json({ token, user: sanitizeUser(updated, role === 'driver' ? driverProfile : null) });
});

// POST /api/profile/payment-methods
router.post('/payment-methods', requireAuth, (req, res) => {
  const { type, cardNumber = '', brand = 'Visa', upiId = '', label = '' } = req.body || {};
  if (!['card', 'upi', 'wallet'].includes(type)) {
    return res.status(400).json({ error: 'Payment method type must be card, upi, or wallet' });
  }

  const db = getDb();
  const id = `pm_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  const digits = String(cardNumber).replace(/\D/g, '');
  const last4 = type === 'card' ? digits.slice(-4) || '4242' : '';

  let finalLabel = label;
  if (!finalLabel) {
    if (type === 'card') finalLabel = `${brand || 'Card'} ending ${last4}`;
    else if (type === 'upi') finalLabel = `UPI (${upiId || 'user@upi'})`;
    else finalLabel = 'RideFlow Wallet';
  }

  const existingCount = db
    .prepare('SELECT COUNT(*) as cnt FROM payment_methods WHERE user_id = ?')
    .get(req.user.id).cnt;
  const isDefault = existingCount === 0 ? 1 : 0;

  db.prepare(`
    INSERT INTO payment_methods (id, user_id, type, label, brand, last4, upi_id, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.user.id, type, finalLabel, type === 'card' ? brand : type.toUpperCase(), last4, upiId, isDefault, now);

  const created = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id);
  return res.status(201).json({
    paymentMethod: {
      id: created.id,
      type: created.type,
      label: created.label,
      brand: created.brand,
      last4: created.last4,
      upiId: created.upi_id,
      isDefault: Boolean(created.is_default),
      createdAt: created.created_at,
    },
  });
});

// PATCH /api/profile/payment-methods/:id/default
router.patch('/payment-methods/:id/default', requireAuth, (req, res) => {
  const db = getDb();
  const pm = db
    .prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!pm) return res.status(404).json({ error: 'Payment method not found' });

  db.prepare('UPDATE payment_methods SET is_default = 0 WHERE user_id = ?').run(req.user.id);
  db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(req.params.id);

  return res.json({ success: true, defaultId: req.params.id });
});

// DELETE /api/profile/payment-methods/:id
router.delete('/payment-methods/:id', requireAuth, (req, res) => {
  const db = getDb();
  const pm = db
    .prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!pm) return res.status(404).json({ error: 'Payment method not found' });

  db.prepare('DELETE FROM payment_methods WHERE id = ?').run(req.params.id);
  if (pm.is_default) {
    const next = db
      .prepare('SELECT id FROM payment_methods WHERE user_id = ? LIMIT 1')
      .get(req.user.id);
    if (next) {
      db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(next.id);
    }
  }
  return res.json({ success: true });
});

module.exports = router;
