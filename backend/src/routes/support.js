const express = require('express');
const crypto = require('crypto');
const { getDb } = require('../db/database');
const { requireAuth, requireRole } = require('../utils/auth');
const { createNotification } = require('../services/notifications');
const { PRESET_LOCATIONS } = require('../utils/locations');

const router = express.Router();

// GET /api/meta/locations
router.get('/locations', (_req, res) => {
  res.json({ locations: PRESET_LOCATIONS });
});

// GET /api/meta/promos
router.get('/promos', (_req, res) => {
  const db = getDb();
  const promos = db.prepare('SELECT * FROM promo_codes WHERE active = 1').all();
  res.json({
    promos: promos.map((p) => ({
      code: p.code,
      description: p.description,
      discountType: p.discount_type,
      discountValue: Number(p.discount_value),
      maxDiscount: Number(p.max_discount),
      minFare: Number(p.min_fare),
    })),
  });
});

// POST /api/meta/promos/validate
router.post('/promos/validate', (req, res) => {
  const { code, fare = 200 } = req.body || {};
  const db = getDb();
  const promo = db
    .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = UPPER(?) AND active = 1')
    .get(String(code || '').trim());

  if (!promo) {
    return res.status(404).json({ valid: false, error: 'Invalid or expired promo code' });
  }
  if (Number(fare) < Number(promo.min_fare)) {
    return res.status(400).json({
      valid: false,
      error: `Minimum fare of ₹${promo.min_fare} required for ${promo.code}`,
    });
  }

  let discount =
    promo.discount_type === 'percent'
      ? (Number(fare) * Number(promo.discount_value)) / 100
      : Number(promo.discount_value);
  if (Number(promo.max_discount) > 0) {
    discount = Math.min(discount, Number(promo.max_discount));
  }
  discount = Math.round(Math.min(discount, Math.max(0, Number(fare) - 10)));

  return res.json({
    valid: true,
    promo: {
      code: promo.code,
      description: promo.description,
      discountType: promo.discount_type,
      discountValue: Number(promo.discount_value),
      maxDiscount: Number(promo.max_discount),
      minFare: Number(promo.min_fare),
      discountAmount: discount,
    },
  });
});

// POST /api/meta/sos - Emergency SOS trigger
router.post('/sos', requireAuth, (req, res) => {
  const { rideId = null, lat = 12.9716, lng = 77.5946, locationLabel = '', message = '' } = req.body || {};
  const db = getDb();
  const id = `sos_${crypto.randomBytes(5).toString('hex')}`;
  const createdAt = new Date().toISOString();

  const contacts = [req.user.emergency_contact_name, req.user.emergency_contact_phone]
    .filter(Boolean)
    .join(' ');
  const contactsNotified = contacts || 'RideFlow 24x7 Safety Desk (+91 1800-102-3040)';

  db.prepare(`
    INSERT INTO sos_alerts (id, ride_id, user_id, lat, lng, location_label, message, contacts_notified, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(
    id,
    rideId,
    req.user.id,
    Number(lat),
    Number(lng),
    locationLabel || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`,
    message || 'Rider triggered Emergency SOS alert.',
    contactsNotified,
    createdAt
  );

  const io = req.app.get('io');
  const alert = {
    id,
    rideId,
    userId: req.user.id,
    userName: req.user.name,
    userPhone: req.user.phone,
    lat: Number(lat),
    lng: Number(lng),
    locationLabel: locationLabel || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`,
    message: message || 'Rider triggered Emergency SOS alert.',
    contactsNotified,
    status: 'active',
    createdAt,
  };

  if (io) {
    io.emit('sos:triggered', alert);
  }

  createNotification(io, {
    userId: req.user.id,
    title: 'SOS Alert Sent',
    body: `Live location shared with ${contactsNotified} & Emergency Safety Team.`,
    type: 'sos',
    rideId,
  });

  return res.status(201).json({ alert });
});

// GET /api/meta/sos
router.get('/sos', requireAuth, (req, res) => {
  const db = getDb();
  const rows =
    req.user.role === 'admin'
      ? db.prepare('SELECT * FROM sos_alerts ORDER BY created_at DESC LIMIT 50').all()
      : db
          .prepare('SELECT * FROM sos_alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
          .all(req.user.id);

  return res.json({ alerts: rows });
});

// GET /api/meta/support/tickets
router.get('/support/tickets', requireAuth, (req, res) => {
  const db = getDb();
  const rows =
    req.user.role === 'admin'
      ? db
          .prepare(`
            SELECT t.*, u.name as user_name, u.email as user_email
            FROM support_tickets t
            JOIN users u ON u.id = t.user_id
            ORDER BY t.created_at DESC
          `)
          .all()
      : db
          .prepare(`
            SELECT t.*, u.name as user_name, u.email as user_email
            FROM support_tickets t
            JOIN users u ON u.id = t.user_id
            WHERE t.user_id = ?
            ORDER BY t.created_at DESC
          `)
          .all(req.user.id);

  return res.json({
    tickets: rows.map((t) => ({
      id: t.id,
      userId: t.user_id,
      userName: t.user_name,
      userEmail: t.user_email,
      rideId: t.ride_id,
      category: t.category,
      subject: t.subject,
      description: t.description,
      status: t.status,
      adminResponse: t.admin_response || '',
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    })),
  });
});

// POST /api/meta/support/tickets
router.post('/support/tickets', requireAuth, (req, res) => {
  const { category, subject, description, rideId = null } = req.body || {};
  if (!category || !subject || !description) {
    return res.status(400).json({ error: 'Category, subject, and description are required' });
  }
  const db = getDb();
  const id = `tkt_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO support_tickets (id, user_id, ride_id, category, subject, description, status, admin_response, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?, ?)
  `).run(id, req.user.id, rideId || null, category, subject.trim(), description.trim(), now, now);

  createNotification(req.app.get('io'), {
    userId: req.user.id,
    title: 'Support Ticket Submitted',
    body: `Ticket ${id} ("${subject.trim()}") received. Our team will respond shortly.`,
    type: 'info',
    rideId,
  });

  return res.status(201).json({
    ticket: {
      id,
      userId: req.user.id,
      userName: req.user.name,
      userEmail: req.user.email,
      rideId,
      category,
      subject: subject.trim(),
      description: description.trim(),
      status: 'open',
      adminResponse: '',
      createdAt: now,
      updatedAt: now,
    },
  });
});

// PATCH /api/meta/support/tickets/:id (Admin or demo response)
router.patch('/support/tickets/:id', requireAuth, requireRole('admin'), (req, res) => {
  const { status = 'resolved', adminResponse = '' } = req.body || {};
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const safeStatus = ['open', 'in_progress', 'resolved'].includes(status) ? status : 'resolved';
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE support_tickets SET status = ?, admin_response = ?, updated_at = ? WHERE id = ?
  `).run(safeStatus, adminResponse.trim(), now, req.params.id);

  createNotification(req.app.get('io'), {
    userId: ticket.user_id,
    title: `Support Ticket Updated (${safeStatus})`,
    body: adminResponse.trim() || `Your ticket "${ticket.subject}" has been marked ${safeStatus}.`,
    type: 'info',
    rideId: ticket.ride_id,
  });

  const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(req.params.id);
  return res.json({ ticket: updated });
});

// GET /api/meta/notifications
router.get('/notifications', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user.id);
  return res.json({
    notifications: rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      type: n.type,
      rideId: n.ride_id,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    })),
  });
});

// POST /api/meta/notifications/read-all
router.post('/notifications/read-all', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  return res.json({ success: true });
});

module.exports = router;
