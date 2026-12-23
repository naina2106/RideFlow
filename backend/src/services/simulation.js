const { getDb } = require('../db/database');
const { haversineKm } = require('../utils/fare');

const activeSimulations = new Map();

function interpolatePoints(waypoints, stepsPerSegment = 14) {
  const result = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const start = waypoints[i];
    const end = waypoints[i + 1];
    for (let s = 1; s <= stepsPerSegment; s++) {
      const t = s / stepsPerSegment;
      result.push({
        lat: Number(start.lat) + (Number(end.lat) - Number(start.lat)) * t,
        lng: Number(start.lng) + (Number(end.lng) - Number(start.lng)) * t,
      });
    }
  }
  return result;
}

function stopSimulation(rideId) {
  const handle = activeSimulations.get(rideId);
  if (handle) {
    clearInterval(handle);
    activeSimulations.delete(rideId);
  }
}

/**
 * Starts smooth simulated GPS updates for a ride moving along a set of waypoints.
 * Automatically stops when reaching destination or when ride status changes.
 */
function startRideSimulation(io, rideId, phase) {
  stopSimulation(rideId);
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId);
  if (!ride || !ride.driver_id) return;

  let waypoints = [];
  let stops = [];
  try {
    stops = JSON.parse(ride.stops_json || '[]');
  } catch {
    stops = [];
  }

  if (phase === 'to_pickup') {
    const startLat = ride.driver_lat ?? ride.pickup_lat + 0.015;
    const startLng = ride.driver_lng ?? ride.pickup_lng - 0.015;
    waypoints = [
      { lat: startLat, lng: startLng },
      { lat: ride.pickup_lat, lng: ride.pickup_lng },
    ];
  } else if (phase === 'to_dropoff') {
    waypoints = [
      { lat: ride.pickup_lat, lng: ride.pickup_lng },
      ...stops.map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) })),
      { lat: ride.dropoff_lat, lng: ride.dropoff_lng },
    ];
  } else {
    return;
  }

  const points = interpolatePoints(waypoints, phase === 'to_pickup' ? 12 : 18);
  let idx = 0;

  const timer = setInterval(() => {
    try {
      const currentRide = db.prepare('SELECT status, driver_id FROM rides WHERE id = ?').get(rideId);
      if (
        !currentRide ||
        currentRide.status === 'cancelled' ||
        currentRide.status === 'completed' ||
        (phase === 'to_pickup' && !['accepted', 'arriving'].includes(currentRide.status)) ||
        (phase === 'to_dropoff' && currentRide.status !== 'in_progress')
      ) {
        stopSimulation(rideId);
        return;
      }

      if (idx >= points.length) {
        stopSimulation(rideId);
        return;
      }

      const pt = points[idx];
      const target = waypoints[waypoints.length - 1];
      const remainingKm = haversineKm(pt.lat, pt.lng, target.lat, target.lng) * 1.25;
      const etaMin = Math.max(1, Math.ceil((remainingKm / 28) * 60));

      db.prepare('UPDATE rides SET driver_lat = ?, driver_lng = ?, eta_min = ? WHERE id = ?').run(
        pt.lat,
        pt.lng,
        etaMin,
        rideId
      );
      db.prepare('UPDATE driver_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(
        pt.lat,
        pt.lng,
        currentRide.driver_id
      );

      if (io) {
        io.to(`ride:${rideId}`).emit('ride:driver_location', {
          rideId,
          driverId: currentRide.driver_id,
          lat: pt.lat,
          lng: pt.lng,
          etaMin,
          phase,
          progress: Math.round(((idx + 1) / points.length) * 100),
          timestamp: new Date().toISOString(),
        });
      }

      idx += 1;
    } catch {
      stopSimulation(rideId);
    }
  }, 1300);

  activeSimulations.set(rideId, timer);
}

module.exports = { startRideSimulation, stopSimulation };
