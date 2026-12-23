const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { SQLITE_PATH } = require('../config/env');

let dbInstance = null;

function initSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('rider', 'driver', 'admin')) DEFAULT 'rider',
      avatar_url TEXT DEFAULT '',
      emergency_contact_name TEXT DEFAULT '',
      emergency_contact_phone TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      vehicle_make TEXT NOT NULL DEFAULT 'Maruti Suzuki',
      vehicle_model TEXT NOT NULL DEFAULT 'Dzire',
      vehicle_color TEXT NOT NULL DEFAULT 'Pearl White',
      plate_number TEXT NOT NULL DEFAULT 'KA 01 AB 1234',
      vehicle_type TEXT NOT NULL DEFAULT 'economy',
      license_number TEXT DEFAULT '',
      is_online INTEGER NOT NULL DEFAULT 1,
      current_lat REAL NOT NULL DEFAULT 12.9716,
      current_lng REAL NOT NULL DEFAULT 77.5946,
      rating_avg REAL NOT NULL DEFAULT 4.8,
      rating_count INTEGER NOT NULL DEFAULT 0,
      total_earnings REAL NOT NULL DEFAULT 0,
      total_trips INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('card', 'upi', 'wallet')),
      label TEXT NOT NULL,
      brand TEXT DEFAULT '',
      last4 TEXT DEFAULT '',
      upi_id TEXT DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
      discount_value REAL NOT NULL,
      max_discount REAL DEFAULT 0,
      min_fare REAL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS rides (
      id TEXT PRIMARY KEY,
      rider_id TEXT NOT NULL REFERENCES users(id),
      driver_id TEXT REFERENCES users(id),
      pickup_address TEXT NOT NULL,
      pickup_lat REAL NOT NULL,
      pickup_lng REAL NOT NULL,
      dropoff_address TEXT NOT NULL,
      dropoff_lat REAL NOT NULL,
      dropoff_lng REAL NOT NULL,
      stops_json TEXT NOT NULL DEFAULT '[]',
      ride_type TEXT NOT NULL DEFAULT 'economy',
      status TEXT NOT NULL CHECK (status IN ('requested', 'accepted', 'arriving', 'in_progress', 'completed', 'cancelled')) DEFAULT 'requested',
      distance_km REAL NOT NULL DEFAULT 0,
      duration_min INTEGER NOT NULL DEFAULT 0,
      base_fare REAL NOT NULL DEFAULT 0,
      distance_fare REAL NOT NULL DEFAULT 0,
      stops_fee REAL NOT NULL DEFAULT 0,
      surge_multiplier REAL NOT NULL DEFAULT 1,
      promo_code TEXT DEFAULT '',
      discount_amount REAL NOT NULL DEFAULT 0,
      cancellation_fee REAL NOT NULL DEFAULT 0,
      estimated_fare REAL NOT NULL DEFAULT 0,
      final_fare REAL NOT NULL DEFAULT 0,
      payment_method_id TEXT,
      payment_method_type TEXT DEFAULT 'card',
      payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'refunded', 'waived')) DEFAULT 'pending',
      declined_by_json TEXT NOT NULL DEFAULT '[]',
      cancelled_by TEXT DEFAULT '',
      cancel_reason TEXT DEFAULT '',
      driver_lat REAL,
      driver_lng REAL,
      eta_min INTEGER DEFAULT 0,
      otp TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      accepted_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      cancelled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('succeeded', 'pending', 'failed', 'refunded')),
      provider TEXT NOT NULL DEFAULT 'stripe_simulated',
      stripe_payment_intent_id TEXT DEFAULT '',
      receipt_number TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ratings (
      id TEXT PRIMARY KEY,
      ride_id TEXT UNIQUE NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      rider_id TEXT NOT NULL REFERENCES users(id),
      driver_id TEXT NOT NULL REFERENCES users(id),
      stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
      comment TEXT DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id TEXT PRIMARY KEY,
      ride_id TEXT REFERENCES rides(id) ON DELETE SET NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      location_label TEXT DEFAULT '',
      message TEXT DEFAULT '',
      contacts_notified TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      ride_id TEXT REFERENCES rides(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')) DEFAULT 'open',
      admin_response TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      ride_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rides_rider ON rides(rider_id);
    CREATE INDEX IF NOT EXISTS idx_rides_driver ON rides(driver_id);
    CREATE INDEX IF NOT EXISTS idx_rides_status ON rides(status);
    CREATE INDEX IF NOT EXISTS idx_payments_ride ON payments(ride_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
  `);
}

function getDb() {
  if (!dbInstance) {
    const dir = path.dirname(SQLITE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    dbInstance = new DatabaseSync(SQLITE_PATH);
    initSchema(dbInstance);
  }
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = { getDb, closeDb };
