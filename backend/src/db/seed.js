const bcrypt = require('bcryptjs');
const { getDb } = require('./database');

function seedDatabase() {
  const db = getDb();
  const now = new Date().toISOString();
  const daysAgo = (d, h = 0) => new Date(Date.now() - d * 86400000 - h * 3600000).toISOString();

  const existing = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
  if (existing && existing.cnt > 0) {
    return { seeded: false, message: 'Database already populated' };
  }

  const passwordHash = bcrypt.hashSync('password123', 10);

  // Seed Users (Riders, Drivers, Admin)
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, avatar_url, emergency_contact_name, emergency_contact_phone, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const users = [
    [
      'usr_rider_1',
      'Aarav Sharma',
      'rider@rideflow.app',
      '+91 98765 43210',
      passwordHash,
      'rider',
      'https://api.dicebear.com/9.x/avataaars/svg?seed=Aarav',
      'Priya Sharma',
      '+91 98765 11122',
      daysAgo(30),
      now,
    ],
    [
      'usr_driver_1',
      'Vikram Patel',
      'driver@rideflow.app',
      '+91 98111 22334',
      passwordHash,
      'driver',
      'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram',
      'Rohan Patel',
      '+91 98111 99887',
      daysAgo(60),
      now,
    ],
    [
      'usr_driver_2',
      'Ananya Nair',
      'ananya.driver@rideflow.app',
      '+91 98450 55667',
      passwordHash,
      'driver',
      'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya',
      'Meera Nair',
      '+91 98450 77889',
      daysAgo(45),
      now,
    ],
    [
      'usr_driver_3',
      'Kabir Verma',
      'kabir.driver@rideflow.app',
      '+91 99001 44332',
      passwordHash,
      'driver',
      'https://api.dicebear.com/9.x/avataaars/svg?seed=Kabir',
      'Sanya Verma',
      '+91 99001 22110',
      daysAgo(40),
      now,
    ],
    [
      'usr_admin_1',
      'Maya Krishnan',
      'admin@rideflow.app',
      '+91 90000 00001',
      passwordHash,
      'admin',
      'https://api.dicebear.com/9.x/avataaars/svg?seed=Maya',
      'Support Desk',
      '+91 1800 102 3040',
      daysAgo(90),
      now,
    ],
  ];

  for (const u of users) insertUser.run(...u);

  // Seed Driver Profiles
  const insertDriver = db.prepare(`
    INSERT INTO driver_profiles (user_id, vehicle_make, vehicle_model, vehicle_color, plate_number, vehicle_type, license_number, is_online, current_lat, current_lng, rating_avg, rating_count, total_earnings, total_trips)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertDriver.run('usr_driver_1', 'Hyundai', 'Aura SX', 'Obsidian Black', 'KA 01 MJ 4821', 'comfort', 'KA01-2021-88412', 1, 12.9716, 77.6012, 4.9, 128, 48620, 142);
  insertDriver.run('usr_driver_2', 'Toyota', 'Innova Hycross', 'Silver Metallic', 'KA 05 NK 7732', 'xl', 'KA05-2020-66201', 1, 12.9524, 77.6305, 4.85, 96, 62450, 118);
  insertDriver.run('usr_driver_3', 'Maruti Suzuki', 'Swift ZXi', 'Pearl Arctic White', 'KA 03 HA 1904', 'economy', 'KA03-2022-44109', 1, 12.9822, 77.5901, 4.75, 74, 31280, 89);

  // Seed Payment Methods for default rider
  const insertPM = db.prepare(`
    INSERT INTO payment_methods (id, user_id, type, label, brand, last4, upi_id, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertPM.run('pm_card_1', 'usr_rider_1', 'card', 'Visa ending 4242', 'Visa', '4242', '', 1, daysAgo(25));
  insertPM.run('pm_upi_1', 'usr_rider_1', 'upi', 'UPI (aarav@okhdfcbank)', 'UPI', '', 'aarav@okhdfcbank', 0, daysAgo(20));
  insertPM.run('pm_wallet_1', 'usr_rider_1', 'wallet', 'RideFlow Wallet (₹2,500)', 'Wallet', '', '', 0, daysAgo(15));

  // Seed Promo Codes
  const insertPromo = db.prepare(`
    INSERT INTO promo_codes (code, description, discount_type, discount_value, max_discount, min_fare, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertPromo.run('RIDE20', '20% off on your next ride (up to ₹120)', 'percent', 20, 120, 100, 1);
  insertPromo.run('WELCOME50', '50% off first ride (up to ₹150)', 'percent', 50, 150, 80, 1);
  insertPromo.run('FLAT100', 'Flat ₹100 off on Airport & XL trips', 'flat', 100, 100, 300, 1);
  insertPromo.run('WEEKEND15', '15% off weekend city rides', 'percent', 15, 90, 90, 1);

  // Seed Past Completed Rides + Payments + Ratings
  const insertRide = db.prepare(`
    INSERT INTO rides (
      id, rider_id, driver_id, pickup_address, pickup_lat, pickup_lng,
      dropoff_address, dropoff_lat, dropoff_lng, stops_json, ride_type, status,
      distance_km, duration_min, base_fare, distance_fare, stops_fee, surge_multiplier,
      promo_code, discount_amount, cancellation_fee, estimated_fare, final_fare,
      payment_method_id, payment_method_type, payment_status, otp,
      created_at, accepted_at, started_at, completed_at, cancelled_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRide.run(
    'ride_demo_1',
    'usr_rider_1',
    'usr_driver_1',
    'MG Road Metro Station, Bengaluru',
    12.9756,
    77.6066,
    'Kempegowda Int’l Airport, Devanahalli',
    13.1986,
    77.7066,
    '[]',
    'comfort',
    'completed',
    34.8,
    58,
    75,
    742,
    0,
    1.0,
    'FLAT100',
    100,
    0,
    717,
    717,
    'pm_card_1',
    'card',
    'paid',
    '4829',
    daysAgo(3, 2),
    daysAgo(3, 1.95),
    daysAgo(3, 1.85),
    daysAgo(3, 0.9),
    null
  );

  insertRide.run(
    'ride_demo_2',
    'usr_rider_1',
    'usr_driver_2',
    'Koramangala 4th Block, Bengaluru',
    12.9352,
    77.6245,
    'Whitefield ITPL, Bengaluru',
    12.9855,
    77.7364,
    JSON.stringify([{ address: 'Indiranagar 100ft Road', lat: 12.9784, lng: 77.6408 }]),
    'xl',
    'completed',
    19.6,
    46,
    110,
    585,
    35,
    1.0,
    'RIDE20',
    120,
    0,
    610,
    610,
    'pm_upi_1',
    'upi',
    'paid',
    '7391',
    daysAgo(7, 4),
    daysAgo(7, 3.95),
    daysAgo(7, 3.85),
    daysAgo(7, 3.1),
    null
  );

  insertRide.run(
    'ride_demo_3',
    'usr_rider_1',
    'usr_driver_3',
    'Jayanagar 4th Block, Bengaluru',
    12.9299,
    77.5838,
    'UB City Mall, Bengaluru',
    12.9716,
    77.596,
    '[]',
    'economy',
    'completed',
    6.4,
    18,
    50,
    117,
    0,
    1.0,
    '',
    0,
    0,
    167,
    167,
    'pm_wallet_1',
    'wallet',
    'paid',
    '2156',
    daysAgo(12, 1),
    daysAgo(12, 0.96),
    daysAgo(12, 0.88),
    daysAgo(12, 0.58),
    null
  );

  const insertPayment = db.prepare(`
    INSERT INTO payments (id, ride_id, user_id, amount, currency, method, status, provider, stripe_payment_intent_id, receipt_number, created_at)
    VALUES (?, ?, ?, ?, 'INR', ?, 'succeeded', 'stripe_simulated', ?, ?, ?)
  `);
  insertPayment.run('pay_demo_1', 'ride_demo_1', 'usr_rider_1', 717, 'card', 'pi_sim_rf881920a', 'RF-2026-1001', daysAgo(3, 0.88));
  insertPayment.run('pay_demo_2', 'ride_demo_2', 'usr_rider_1', 610, 'upi', 'pi_sim_rf772814b', 'RF-2026-1002', daysAgo(7, 3.05));
  insertPayment.run('pay_demo_3', 'ride_demo_3', 'usr_rider_1', 167, 'wallet', 'pi_sim_rf664102c', 'RF-2026-1003', daysAgo(12, 0.55));

  const insertRating = db.prepare(`
    INSERT INTO ratings (id, ride_id, rider_id, driver_id, stars, comment, tags_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRating.run('rat_demo_1', 'ride_demo_1', 'usr_rider_1', 'usr_driver_1', 5, 'Super smooth airport ride, spotless car and right on time!', '["Clean Car","Punctual","Smooth Driving"]', daysAgo(3, 0.8));
  insertRating.run('rat_demo_2', 'ride_demo_2', 'usr_rider_1', 'usr_driver_2', 5, 'Easy multi-stop pickup at Indiranagar. Very polite driver.', '["Great Route","Polite"]', daysAgo(7, 3.0));

  // Seed sample support ticket
  db.prepare(`
    INSERT INTO support_tickets (id, user_id, ride_id, category, subject, description, status, admin_response, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'tkt_demo_1',
    'usr_rider_1',
    'ride_demo_1',
    'Receipt & Billing',
    'Need GST invoice copy for airport ride',
    'Hi team, could you confirm my GST billing email for ride RF-2026-1001?',
    'resolved',
    'Your downloadable receipt with full fare breakdown is ready inside Ride History → View Receipt.',
    daysAgo(2),
    daysAgo(1)
  );

  // Seed welcome notification
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, body, type, ride_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    'notif_welcome_1',
    'usr_rider_1',
    'Welcome to RideFlow!',
    'Use promo code WELCOME50 for 50% off your next ride (up to ₹150).',
    'promo',
    null,
    daysAgo(1)
  );

  return { seeded: true, message: 'Seeded demo users, drivers, promos, rides, payments & ratings' };
}

if (require.main === module) {
  console.log(seedDatabase().message);
}

module.exports = { seedDatabase };
