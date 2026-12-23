const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const { getDb } = require('../db/database');

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function sanitizeUser(user, driverProfile = null) {
  if (!user) return null;
  const safe = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    avatarUrl: user.avatar_url || '',
    emergencyContactName: user.emergency_contact_name || '',
    emergencyContactPhone: user.emergency_contact_phone || '',
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
  if (driverProfile) {
    safe.driverProfile = {
      vehicleMake: driverProfile.vehicle_make,
      vehicleModel: driverProfile.vehicle_model,
      vehicleColor: driverProfile.vehicle_color,
      plateNumber: driverProfile.plate_number,
      vehicleType: driverProfile.vehicle_type,
      licenseNumber: driverProfile.license_number,
      isOnline: Boolean(driverProfile.is_online),
      currentLat: driverProfile.current_lat,
      currentLng: driverProfile.current_lng,
      ratingAvg: Number(driverProfile.rating_avg),
      ratingCount: Number(driverProfile.rating_count),
      totalEarnings: Number(driverProfile.total_earnings),
      totalTrips: Number(driverProfile.total_trips),
    };
  }
  return safe;
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'User account not found' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
    }
    next();
  };
}

module.exports = { signToken, sanitizeUser, requireAuth, requireRole };
