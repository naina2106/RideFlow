const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { PORT, CLIENT_URL, STRIPE_SECRET_KEY } = require('./config/env');
const { getDb } = require('./db/database');
const { seedDatabase } = require('./db/seed');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const rideRoutes = require('./routes/rides');
const driverRoutes = require('./routes/drivers');
const metaRoutes = require('./routes/support');

function createApp() {
  getDb();
  seedDatabase();

  const app = express();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  app.set('io', io);

  app.use(
    cors({
      origin: (origin, cb) => cb(null, true),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rideflow-backend',
      database: 'sqlite (node:sqlite)',
      stripeMode: STRIPE_SECRET_KEY ? 'live' : 'simulated',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/rides', rideRoutes);
  app.use('/api/drivers', driverRoutes);
  app.use('/api/meta', metaRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  // Error handler
  app.use((err, _req, res, _next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  // Socket.IO realtime channels
  io.on('connection', (socket) => {
    socket.on('join:user', (userId) => {
      if (userId) socket.join(`user:${userId}`);
    });

    socket.on('join:ride', (rideId) => {
      if (rideId) socket.join(`ride:${rideId}`);
    });

    socket.on('leave:ride', (rideId) => {
      if (rideId) socket.leave(`ride:${rideId}`);
    });

    socket.on('driver:location_update', (payload) => {
      const { rideId, driverId, lat, lng, etaMin } = payload || {};
      if (!rideId || typeof lat !== 'number' || typeof lng !== 'number') return;
      try {
        const db = getDb();
        db.prepare('UPDATE rides SET driver_lat = ?, driver_lng = ?, eta_min = COALESCE(?, eta_min) WHERE id = ?').run(
          lat,
          lng,
          typeof etaMin === 'number' ? etaMin : null,
          rideId
        );
        if (driverId) {
          db.prepare('UPDATE driver_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(
            lat,
            lng,
            driverId
          );
        }
        io.to(`ride:${rideId}`).emit('ride:driver_location', {
          rideId,
          driverId,
          lat,
          lng,
          etaMin: etaMin || 2,
          phase: 'live',
          timestamp: new Date().toISOString(),
        });
      } catch {
        // Ignore transient write errors on high-frequency pings
      }
    });
  });

  return { app, server, io };
}

if (require.main === module) {
  const { server } = createApp();
  server.listen(PORT, () => {
    console.log(`RideFlow API running on http://localhost:${PORT} (CORS allowed for ${CLIENT_URL})`);
  });
}

module.exports = { createApp };
