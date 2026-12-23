const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/database');
const { signToken, sanitizeUser, requireAuth } = require('../utils/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const {
      name,
      email,
      phone = '',
      password,
      role = 'rider',
      vehicleMake,
      vehicleModel,
      vehicleColor,
      plateNumber,
      vehicleType = 'economy',
    } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const safeRole = ['rider', 'driver'].includes(role) ? role : 'rider';

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(password, 10);
    const avatarUrl = `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name.trim())}`;

    db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, avatar_url, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), normalizedEmail, String(phone).trim(), hash, safeRole, avatarUrl, now, now);

    // Give new rider a starter RideFlow Wallet
    db.prepare(`
      INSERT INTO payment_methods (id, user_id, type, label, brand, last4, upi_id, is_default, created_at)
      VALUES (?, ?, 'wallet', 'RideFlow Wallet (₹2,500)', 'Wallet', '', '', 1, ?)
    `).run(`pm_${crypto.randomBytes(5).toString('hex')}`, id, now);

    let driverProfile = null;
    if (safeRole === 'driver') {
      db.prepare(`
        INSERT INTO driver_profiles (user_id, vehicle_make, vehicle_model, vehicle_color, plate_number, vehicle_type, is_online, current_lat, current_lng, rating_avg, rating_count, total_earnings, total_trips)
        VALUES (?, ?, ?, ?, ?, ?, 1, 12.9716, 77.5946, 5.0, 0, 0, 0)
      `).run(
        id,
        vehicleMake || 'Maruti Suzuki',
        vehicleModel || 'Dzire',
        vehicleColor || 'Pearl White',
        plateNumber || `KA 01 ${Math.floor(1000 + Math.random() * 9000)}`,
        vehicleType || 'economy'
      );
      driverProfile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(id);
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const token = signToken(user);

    return res.status(201).json({
      token,
      user: sanitizeUser(user, driverProfile),
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const driverProfile =
      user.role === 'driver'
        ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(user.id)
        : null;
    const token = signToken(user);

    return res.json({
      token,
      user: sanitizeUser(user, driverProfile),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const driverProfile =
    req.user.role === 'driver'
      ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user.id)
      : null;
  const paymentMethods = db
    .prepare('SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user.id);

  return res.json({
    user: sanitizeUser(req.user, driverProfile),
    paymentMethods: paymentMethods.map((pm) => ({
      id: pm.id,
      type: pm.type,
      label: pm.label,
      brand: pm.brand,
      last4: pm.last4,
      upiId: pm.upi_id,
      isDefault: Boolean(pm.is_default),
      createdAt: pm.created_at,
    })),
  });
});

module.exports = router;
