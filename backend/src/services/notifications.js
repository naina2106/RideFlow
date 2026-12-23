const crypto = require('crypto');
const { getDb } = require('../db/database');

function createNotification(io, { userId, title, body, type = 'info', rideId = null }) {
  const db = getDb();
  const id = `notif_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO notifications (id, user_id, title, body, type, ride_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, userId, title, body, type, rideId, createdAt);

  const payload = { id, userId, title, body, type, rideId, isRead: false, createdAt };
  if (io) {
    io.to(`user:${userId}`).emit('notification:new', payload);
  }
  return payload;
}

module.exports = { createNotification };
