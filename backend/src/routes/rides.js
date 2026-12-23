const express = require('express');
const crypto = require('crypto');
const { getDb } = require('../db/database');
const { requireAuth, requireRole } = require('../utils/auth');
const { RIDE_TYPES, calculateFare, calculateCancellationFee } = require('../utils/fare');
const { formatRide } = require('../utils/rideFormatter');
const { createNotification } = require('../services/notifications');
const { startRideSimulation, stopSimulation } = require('../services/simulation');
const { STRIPE_SECRET_KEY } = require('../config/env');

const router = express.Router();

// POST /api/rides/fare-estimate (public so landing/rider preview works)
router.post('/fare-estimate', (req, res) => {
  const { pickup, stops = [], dropoff, promoCode = '' } = req.body || {};
  if (!pickup?.lat || !pickup?.lng || !dropoff?.lat || !dropoff?.lng) {
    return res.status(400).json({ error: 'Valid pickup and dropoff coordinates are required' });
  }

  const db = getDb();
  const activeDemandCount = db
    .prepare("SELECT COUNT(*) as cnt FROM rides WHERE status IN ('requested', 'accepted', 'arriving')")
    .get().cnt;

  let promo = null;
  let promoError = '';
  if (promoCode && String(promoCode).trim()) {
    promo = db
      .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = UPPER(?) AND active = 1')
      .get(String(promoCode).trim());
    if (!promo) promoError = 'Invalid promo code';
  }

  const estimates = RIDE_TYPES.map((rt) => {
    const calc = calculateFare({
      pickup,
      stops,
      dropoff,
      rideTypeId: rt.id,
      promo,
      activeDemandCount,
    });
    return {
      rideTypeId: rt.id,
      name: rt.name,
      tagline: rt.tagline,
      seats: rt.seats,
      icon: rt.icon,
      distanceKm: calc.distanceKm,
      durationMin: calc.durationMin,
      etaMin: calc.etaMin,
      baseFare: calc.baseFare,
      distanceFare: calc.distanceFare,
      stopsFee: calc.stopsFee,
      surgeMultiplier: calc.surgeMultiplier,
      subtotal: calc.subtotal,
      discountAmount: calc.discountAmount,
      totalFare: calc.totalFare,
      promoApplied: promo && calc.discountAmount > 0 ? promo.code : '',
    };
  });

  return res.json({
    estimates,
    promo: promo
      ? {
          code: promo.code,
          description: promo.description,
          minFare: Number(promo.min_fare),
        }
      : null,
    promoError,
  });
});

// GET /api/rides/active - Get current active ride for rider or driver
router.get('/active', requireAuth, (req, res) => {
  const db = getDb();
  let ride = null;
  if (req.user.role === 'driver') {
    ride = db
      .prepare(`
        SELECT * FROM rides
        WHERE driver_id = ? AND status IN ('accepted', 'arriving', 'in_progress')
        ORDER BY created_at DESC LIMIT 1
      `)
      .get(req.user.id);
  } else {
    ride = db
      .prepare(`
        SELECT * FROM rides
        WHERE rider_id = ? AND (
          status IN ('requested', 'accepted', 'arriving', 'in_progress')
          OR (status = 'completed' AND payment_status = 'pending')
        )
        ORDER BY created_at DESC LIMIT 1
      `)
      .get(req.user.id);
  }
  return res.json({ ride: formatRide(ride) });
});

// GET /api/rides/available - Pending ride requests for drivers
router.get('/available', requireAuth, requireRole('driver', 'admin'), (req, res) => {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM rides WHERE status = 'requested' ORDER BY created_at DESC")
    .all();

  const available = rows
    .filter((r) => {
      try {
        const declined = JSON.parse(r.declined_by_json || '[]');
        return !declined.includes(req.user.id);
      } catch {
        return true;
      }
    })
    .map(formatRide);

  return res.json({ rides: available });
});

// GET /api/rides - Ride history for current user (rider/driver/admin)
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  let rows = [];
  if (req.user.role === 'admin') {
    rows = db.prepare('SELECT * FROM rides ORDER BY created_at DESC LIMIT 100').all();
  } else if (req.user.role === 'driver') {
    rows = db
      .prepare('SELECT * FROM rides WHERE driver_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.user.id);
  } else {
    rows = db
      .prepare('SELECT * FROM rides WHERE rider_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.user.id);
  }
  return res.json({ rides: rows.map(formatRide) });
});

// GET /api/rides/:id
router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });

  const canView =
    req.user.role === 'admin' ||
    ride.rider_id === req.user.id ||
    ride.driver_id === req.user.id ||
    (req.user.role === 'driver' && ride.status === 'requested');

  if (!canView) return res.status(403).json({ error: 'Forbidden' });
  return res.json({ ride: formatRide(ride) });
});

// POST /api/rides - Request a new ride
router.post('/', requireAuth, (req, res) => {
  try {
    const {
      pickup,
      dropoff,
      stops = [],
      rideType = 'economy',
      promoCode = '',
      paymentMethodId = '',
      paymentMethodType = 'card',
      autoMatchDemo = true,
    } = req.body || {};

    if (!pickup?.address || !pickup?.lat || !pickup?.lng || !dropoff?.address || !dropoff?.lat || !dropoff?.lng) {
      return res.status(400).json({ error: 'Pickup and drop-off locations are required' });
    }

    const db = getDb();
    const safeStops = (Array.isArray(stops) ? stops : [])
      .filter((s) => s && s.address && s.lat !== undefined && s.lng !== undefined)
      .slice(0, 4);

    let promo = null;
    if (promoCode && String(promoCode).trim()) {
      promo = db
        .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = UPPER(?) AND active = 1')
        .get(String(promoCode).trim());
    }

    const activeDemandCount = db
      .prepare("SELECT COUNT(*) as cnt FROM rides WHERE status IN ('requested', 'accepted', 'arriving')")
      .get().cnt;

    const calc = calculateFare({
      pickup,
      stops: safeStops,
      dropoff,
      rideTypeId: rideType,
      promo,
      activeDemandCount,
    });

    const id = `ride_${crypto.randomBytes(6).toString('hex')}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO rides (
        id, rider_id, pickup_address, pickup_lat, pickup_lng,
        dropoff_address, dropoff_lat, dropoff_lng, stops_json, ride_type, status,
        distance_km, duration_min, base_fare, distance_fare, stops_fee, surge_multiplier,
        promo_code, discount_amount, cancellation_fee, estimated_fare, final_fare,
        payment_method_id, payment_method_type, payment_status, otp, eta_min, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', ?, ?, ?)
    `).run(
      id,
      req.user.id,
      pickup.address,
      Number(pickup.lat),
      Number(pickup.lng),
      dropoff.address,
      Number(dropoff.lat),
      Number(dropoff.lng),
      JSON.stringify(safeStops),
      calc.rideType.id,
      calc.distanceKm,
      calc.durationMin,
      calc.baseFare,
      calc.distanceFare,
      calc.stopsFee,
      calc.surgeMultiplier,
      promo && calc.discountAmount > 0 ? promo.code : '',
      calc.discountAmount,
      calc.totalFare,
      calc.totalFare,
      paymentMethodId || '',
      paymentMethodType || 'card',
      otp,
      calc.etaMin,
      now
    );

    const created = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(id));
    const io = req.app.get('io');

    if (io) {
      io.emit('ride:created', created);
    }

    createNotification(io, {
      userId: req.user.id,
      title: 'Ride Requested',
      body: `Searching for nearby ${calc.rideType.name} drivers to ${dropoff.address}.`,
      type: 'ride',
      rideId: id,
    });

    // Notify online drivers
    const onlineDrivers = db
      .prepare('SELECT user_id FROM driver_profiles WHERE is_online = 1')
      .all();
    for (const d of onlineDrivers) {
      createNotification(io, {
        userId: d.user_id,
        title: 'New Ride Request',
        body: `${pickup.address} → ${dropoff.address} • Est. ₹${calc.totalFare}`,
        type: 'request',
        rideId: id,
      });
    }

    // Optional instant-demo auto-match hint handled explicitly by frontend or button
    if (autoMatchDemo === 'instant') {
      const driver = onlineDrivers[0];
      if (driver) {
        assignDriverToRide(db, io, id, driver.user_id);
        return res.status(201).json({ ride: formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(id)) });
      }
    }

    return res.status(201).json({ ride: created });
  } catch (err) {
    console.error('Create ride error:', err);
    return res.status(500).json({ error: 'Failed to create ride request' });
  }
});

function assignDriverToRide(db, io, rideId, driverId) {
  const driverProfile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(driverId);
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId);
  const startLat = driverProfile?.current_lat ?? Number(ride.pickup_lat) + 0.012;
  const startLng = driverProfile?.current_lng ?? Number(ride.pickup_lng) - 0.012;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE rides
    SET driver_id = ?, status = 'accepted', driver_lat = ?, driver_lng = ?, accepted_at = ?, eta_min = 4
    WHERE id = ?
  `).run(driverId, startLat, startLng, now, rideId);

  const formatted = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId));

  if (io) {
    io.to(`ride:${rideId}`).emit('ride:accepted', formatted);
    io.emit('ride:updated', formatted);
  }

  createNotification(io, {
    userId: formatted.riderId,
    title: 'Driver Assigned!',
    body: `${formatted.driver?.name || 'Your driver'} (${formatted.driver?.plateNumber || ''}) is heading to pickup. OTP: ${formatted.otp}`,
    type: 'ride',
    rideId,
  });

  startRideSimulation(io, rideId, 'to_pickup');
  return formatted;
}

// POST /api/rides/:id/accept - Driver accepts ride (also supports demo auto-match)
router.post('/:id/accept', requireAuth, (req, res) => {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.status !== 'requested') {
    return res.status(409).json({ error: `Ride is already ${ride.status}` });
  }

  let driverId = req.user.id;
  if (req.user.role === 'rider') {
    // Allow rider to click "Quick Match Demo Driver" so single-user testing is seamless
    const demoDriver = db
      .prepare('SELECT user_id FROM driver_profiles WHERE is_online = 1 ORDER BY rating_avg DESC LIMIT 1')
      .get();
    if (!demoDriver) return res.status(409).json({ error: 'No online drivers available' });
    driverId = demoDriver.user_id;
  }

  const formatted = assignDriverToRide(db, req.app.get('io'), ride.id, driverId);
  return res.json({ ride: formatted });
});

// POST /api/rides/:id/decline - Driver declines ride
router.post('/:id/decline', requireAuth, requireRole('driver', 'admin'), (req, res) => {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });

  let declined = [];
  try {
    declined = JSON.parse(ride.declined_by_json || '[]');
  } catch {
    declined = [];
  }
  if (!declined.includes(req.user.id)) declined.push(req.user.id);

  db.prepare('UPDATE rides SET declined_by_json = ? WHERE id = ?').run(JSON.stringify(declined), ride.id);
  return res.json({ success: true });
});

// POST /api/rides/:id/status - Advance ride status (arriving, in_progress, completed)
router.post('/:id/status', requireAuth, (req, res) => {
  const { status } = req.body || {};
  const allowed = ['arriving', 'in_progress', 'completed'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Status must be arriving, in_progress, or completed' });
  }

  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.status === 'cancelled' || ride.status === 'completed') {
    return res.status(409).json({ error: `Cannot update a ${ride.status} ride` });
  }

  const isAuthorized =
    req.user.role === 'admin' ||
    ride.driver_id === req.user.id ||
    (ride.rider_id === req.user.id && req.body.demoAdvance === true);
  if (!isAuthorized) {
    return res.status(403).json({ error: 'Only the assigned driver can update ride status' });
  }

  const now = new Date().toISOString();
  const io = req.app.get('io');

  if (status === 'arriving') {
    db.prepare("UPDATE rides SET status = 'arriving', driver_lat = pickup_lat, driver_lng = pickup_lng, eta_min = 1 WHERE id = ?").run(
      ride.id
    );
    createNotification(io, {
      userId: ride.rider_id,
      title: 'Driver Arrived at Pickup',
      body: `Share OTP ${ride.otp} with your driver to start the trip.`,
      type: 'ride',
      rideId: ride.id,
    });
  } else if (status === 'in_progress') {
    db.prepare("UPDATE rides SET status = 'in_progress', started_at = ?, eta_min = ? WHERE id = ?").run(
      now,
      ride.duration_min || 12,
      ride.id
    );
    createNotification(io, {
      userId: ride.rider_id,
      title: 'Trip Started',
      body: `En route to ${ride.dropoff_address}. Stay safe — SOS is available anytime.`,
      type: 'ride',
      rideId: ride.id,
    });
    startRideSimulation(io, ride.id, 'to_dropoff');
  } else if (status === 'completed') {
    stopSimulation(ride.id);
    db.prepare(
      "UPDATE rides SET status = 'completed', completed_at = ?, final_fare = estimated_fare, driver_lat = dropoff_lat, driver_lng = dropoff_lng, eta_min = 0 WHERE id = ?"
    ).run(now, ride.id);

    if (ride.driver_id) {
      const driverShare = Math.round(Number(ride.estimated_fare || 0) * 0.85);
      db.prepare(`
        UPDATE driver_profiles
        SET total_earnings = total_earnings + ?, total_trips = total_trips + 1
        WHERE user_id = ?
      `).run(driverShare, ride.driver_id);
    }

    createNotification(io, {
      userId: ride.rider_id,
      title: 'Trip Completed!',
      body: `Final fare ₹${ride.estimated_fare}. Complete payment and rate your driver.`,
      type: 'payment',
      rideId: ride.id,
    });
  }

  const formatted = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id));
  if (io) {
    io.to(`ride:${ride.id}`).emit('ride:status', formatted);
    io.emit('ride:updated', formatted);
  }
  return res.json({ ride: formatted });
});

// POST /api/rides/:id/cancel
router.post('/:id/cancel', requireAuth, (req, res) => {
  const { reason = 'Changed plans' } = req.body || {};
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (['completed', 'cancelled'].includes(ride.status)) {
    return res.status(409).json({ error: `Ride is already ${ride.status}` });
  }
  if (ride.rider_id !== req.user.id && ride.driver_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  stopSimulation(ride.id);
  const fee = req.user.id === ride.rider_id ? calculateCancellationFee(ride) : 0;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE rides
    SET status = 'cancelled',
        cancelled_by = ?,
        cancel_reason = ?,
        cancellation_fee = ?,
        final_fare = ?,
        payment_status = ?,
        cancelled_at = ?
    WHERE id = ?
  `).run(req.user.role, String(reason).trim(), fee, fee, fee > 0 ? 'pending' : 'waived', now, ride.id);

  const formatted = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id));
  const io = req.app.get('io');
  if (io) {
    io.to(`ride:${ride.id}`).emit('ride:cancelled', formatted);
    io.emit('ride:updated', formatted);
  }

  createNotification(io, {
    userId: ride.rider_id,
    title: 'Ride Cancelled',
    body: fee > 0 ? `Ride cancelled. A cancellation fee of ₹${fee} applies.` : 'Ride cancelled with no fee.',
    type: 'warning',
    rideId: ride.id,
  });

  if (ride.driver_id) {
    createNotification(io, {
      userId: ride.driver_id,
      title: 'Ride Cancelled by Rider',
      body: `Trip to ${ride.dropoff_address} was cancelled.`,
      type: 'warning',
      rideId: ride.id,
    });
  }

  return res.json({ ride: formatted, cancellationFee: fee });
});

// POST /api/rides/:id/pay - Stripe payment processing (simulated by default, real Stripe when key is set)
router.post('/:id/pay', requireAuth, async (req, res) => {
  try {
    const { method = 'card', cardLast4 = '4242', upiId = '', tip = 0 } = req.body || {};
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.rider_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (ride.payment_status === 'paid') {
      return res.status(409).json({ error: 'This ride is already paid' });
    }

    const baseAmount = Number(ride.final_fare || ride.estimated_fare || 0);
    const totalAmount = Math.max(0, Math.round(baseAmount + Number(tip || 0)));
    let provider = 'stripe_simulated';
    let stripeIntentId = `pi_sim_${crypto.randomBytes(6).toString('hex')}`;

    if (STRIPE_SECRET_KEY && STRIPE_SECRET_KEY.startsWith('sk_')) {
      try {
        const Stripe = require('stripe');
        const stripe = Stripe(STRIPE_SECRET_KEY);
        const intent = await stripe.paymentIntents.create({
          amount: totalAmount * 100,
          currency: 'inr',
          automatic_payment_methods: { enabled: true },
          metadata: { rideId: ride.id, riderId: ride.rider_id },
        });
        provider = 'stripe_live';
        stripeIntentId = intent.id;
      } catch (stripeErr) {
        console.warn('Stripe API fallback to simulated mode:', stripeErr.message);
      }
    }

    const paymentId = `pay_${crypto.randomBytes(6).toString('hex')}`;
    const receiptNumber = `RF-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO payments (id, ride_id, user_id, amount, currency, method, status, provider, stripe_payment_intent_id, receipt_number, created_at)
      VALUES (?, ?, ?, ?, 'INR', ?, 'succeeded', ?, ?, ?, ?)
    `).run(paymentId, ride.id, req.user.id, totalAmount, method, provider, stripeIntentId, receiptNumber, now);

    db.prepare(`
      UPDATE rides SET payment_status = 'paid', payment_method_type = ?, final_fare = ? WHERE id = ?
    `).run(method, totalAmount, ride.id);

    const formatted = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id));
    const io = req.app.get('io');
    if (io) {
      io.to(`ride:${ride.id}`).emit('ride:paid', formatted);
    }

    createNotification(io, {
      userId: ride.rider_id,
      title: 'Payment Successful',
      body: `₹${totalAmount} paid via ${method.toUpperCase()}. Receipt #${receiptNumber} is ready.`,
      type: 'payment',
      rideId: ride.id,
    });

    if (ride.driver_id && Number(tip) > 0) {
      db.prepare('UPDATE driver_profiles SET total_earnings = total_earnings + ? WHERE user_id = ?').run(
        Number(tip),
        ride.driver_id
      );
      createNotification(io, {
        userId: ride.driver_id,
        title: 'Tip Received!',
        body: `Your rider added a ₹${tip} tip for trip ${ride.id}.`,
        type: 'payment',
        rideId: ride.id,
      });
    }

    return res.json({
      ride: formatted,
      payment: formatted.payment,
      meta: { cardLast4, upiId, tip: Number(tip || 0) },
    });
  } catch (err) {
    console.error('Payment error:', err);
    return res.status(500).json({ error: 'Payment processing failed' });
  }
});

// GET /api/rides/:id/receipt - Downloadable receipt (JSON or printable HTML via ?format=html)
router.get('/:id/receipt', requireAuth, (req, res) => {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.rider_id !== req.user.id && ride.driver_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const r = formatRide(ride);
  if (req.query.format === 'html') {
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>RideFlow Receipt ${r.payment?.receiptNumber || r.id}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f3f4f6; margin: 0; padding: 32px; color: #111827; }
    .card { max-width: 620px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 32px; box-shadow: 0 10px 30px rgba(0,0,0,0.08); }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #f3f4f6; padding-bottom: 18px; margin-bottom: 20px; }
    .brand { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
    .brand span { color: #10b981; }
    .badge { background: #ecfdf5; color: #059669; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; text-transform: uppercase; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; }
    .muted { color: #6b7280; }
    .total { border-top: 2px solid #111827; margin-top: 12px; padding-top: 14px; font-size: 20px; font-weight: 800; }
    .route { background: #f9fafb; border-radius: 12px; padding: 14px 16px; margin: 18px 0; font-size: 14px; line-height: 1.6; }
    .btn { margin-top: 24px; background: #111827; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; cursor: pointer; font-weight: 600; }
    @media print { .btn { display: none; } body { background: #fff; padding: 0; } .card { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="brand">Ride<span>Flow</span></div>
        <div class="muted" style="font-size:12px;">Receipt #${r.payment?.receiptNumber || r.id}</div>
      </div>
      <span class="badge">${r.paymentStatus}</span>
    </div>
    <div class="row"><span class="muted">Rider</span><strong>${r.rider?.name || 'Rider'}</strong></div>
    <div class="row"><span class="muted">Driver</span><strong>${r.driver ? `${r.driver.name} • ${r.driver.plateNumber}` : 'Unassigned'}</strong></div>
    <div class="row"><span class="muted">Vehicle / Tier</span><span>${r.rideTypeName}</span></div>
    <div class="row"><span class="muted">Date</span><span>${new Date(r.completedAt || r.createdAt).toLocaleString()}</span></div>
    <div class="route">
      <div><strong>Pickup:</strong> ${r.pickup.address}</div>
      ${r.stops.map((s, i) => `<div><strong>Stop ${i + 1}:</strong> ${s.address}</div>`).join('')}
      <div><strong>Drop-off:</strong> ${r.dropoff.address}</div>
      <div class="muted" style="margin-top:6px;">Distance: ${r.distanceKm} km • Duration: ${r.durationMin} min</div>
    </div>
    <div class="row"><span class="muted">Base Fare</span><span>₹${r.baseFare}</span></div>
    <div class="row"><span class="muted">Distance & Time Fare</span><span>₹${r.distanceFare}</span></div>
    ${r.stopsFee > 0 ? `<div class="row"><span class="muted">Multi-Stop Fee</span><span>₹${r.stopsFee}</span></div>` : ''}
    ${r.surgeMultiplier > 1 ? `<div class="row"><span class="muted">Demand Multiplier</span><span>${r.surgeMultiplier}×</span></div>` : ''}
    ${r.discountAmount > 0 ? `<div class="row" style="color:#059669;"><span>Promo (${r.promoCode})</span><span>-₹${r.discountAmount}</span></div>` : ''}
    ${r.cancellationFee > 0 ? `<div class="row"><span class="muted">Cancellation Fee</span><span>₹${r.cancellationFee}</span></div>` : ''}
    <div class="row total"><span>Total Paid (${(r.payment?.method || r.paymentMethodType).toUpperCase()})</span><span>₹${r.finalFare}</span></div>
    <div class="muted" style="font-size:11px; margin-top:14px;">Payment Ref: ${r.payment?.stripePaymentIntentId || 'N/A'} • Provider: ${r.payment?.provider || 'Stripe'}</div>
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  }

  return res.json({
    receipt: {
      receiptNumber: r.payment?.receiptNumber || r.id,
      rideId: r.id,
      date: r.completedAt || r.createdAt,
      rider: r.rider,
      driver: r.driver,
      pickup: r.pickup,
      stops: r.stops,
      dropoff: r.dropoff,
      distanceKm: r.distanceKm,
      durationMin: r.durationMin,
      rideTypeName: r.rideTypeName,
      breakdown: {
        baseFare: r.baseFare,
        distanceFare: r.distanceFare,
        stopsFee: r.stopsFee,
        surgeMultiplier: r.surgeMultiplier,
        promoCode: r.promoCode,
        discountAmount: r.discountAmount,
        cancellationFee: r.cancellationFee,
        totalPaid: r.finalFare,
      },
      payment: r.payment,
      paymentStatus: r.paymentStatus,
    },
  });
});

// POST /api/rides/:id/rating - Rider rates driver (1-5 stars + review)
router.post('/:id/rating', requireAuth, (req, res) => {
  const { stars, comment = '', tags = [] } = req.body || {};
  const starNum = Number(stars);
  if (!Number.isInteger(starNum) || starNum < 1 || starNum > 5) {
    return res.status(400).json({ error: 'Stars must be an integer between 1 and 5' });
  }

  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.rider_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only the rider can rate this trip' });
  }
  if (!ride.driver_id) {
    return res.status(400).json({ error: 'No driver assigned to rate' });
  }

  const existing = db.prepare('SELECT id FROM ratings WHERE ride_id = ?').get(ride.id);
  if (existing) {
    return res.status(409).json({ error: 'You have already rated this ride' });
  }

  const id = `rat_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO ratings (id, ride_id, rider_id, driver_id, stars, comment, tags_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, ride.id, req.user.id, ride.driver_id, starNum, String(comment).trim(), JSON.stringify(Array.isArray(tags) ? tags : []), now);

  // Recalculate driver's average rating
  const stats = db
    .prepare('SELECT AVG(stars) as avg_stars, COUNT(*) as cnt FROM ratings WHERE driver_id = ?')
    .get(ride.driver_id);

  db.prepare('UPDATE driver_profiles SET rating_avg = ?, rating_count = ? WHERE user_id = ?').run(
    Math.round(Number(stats.avg_stars || 5) * 100) / 100,
    Number(stats.cnt || 1),
    ride.driver_id
  );

  createNotification(req.app.get('io'), {
    userId: ride.driver_id,
    title: `New ${starNum}★ Rating Received`,
    body: comment ? `"${String(comment).trim()}"` : 'A rider rated your recent trip!',
    type: 'info',
    rideId: ride.id,
  });

  const formatted = formatRide(db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id));
  return res.status(201).json({ ride: formatted, rating: formatted.rating });
});

module.exports = router;
