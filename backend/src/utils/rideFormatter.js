const { getDb } = require('../db/database');
const { RIDE_TYPES } = require('./fare');

function formatRide(ride) {
  if (!ride) return null;
  const db = getDb();

  const rider = db
    .prepare('SELECT id, name, email, phone, avatar_url, emergency_contact_name, emergency_contact_phone FROM users WHERE id = ?')
    .get(ride.rider_id);

  let driver = null;
  if (ride.driver_id) {
    const driverUser = db
      .prepare('SELECT id, name, email, phone, avatar_url FROM users WHERE id = ?')
      .get(ride.driver_id);
    const driverProfile = db
      .prepare('SELECT * FROM driver_profiles WHERE user_id = ?')
      .get(ride.driver_id);
    if (driverUser) {
      driver = {
        id: driverUser.id,
        name: driverUser.name,
        phone: driverUser.phone || '',
        avatarUrl: driverUser.avatar_url || '',
        vehicleMake: driverProfile?.vehicle_make || 'Maruti Suzuki',
        vehicleModel: driverProfile?.vehicle_model || 'Dzire',
        vehicleColor: driverProfile?.vehicle_color || 'Pearl White',
        plateNumber: driverProfile?.plate_number || 'KA 01 AB 1234',
        ratingAvg: Number(driverProfile?.rating_avg || 4.8),
        ratingCount: Number(driverProfile?.rating_count || 0),
        currentLat: Number(ride.driver_lat ?? driverProfile?.current_lat ?? ride.pickup_lat),
        currentLng: Number(ride.driver_lng ?? driverProfile?.current_lng ?? ride.pickup_lng),
      };
    }
  }

  const payment = db
    .prepare('SELECT * FROM payments WHERE ride_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(ride.id);

  const rating = db
    .prepare('SELECT * FROM ratings WHERE ride_id = ? LIMIT 1')
    .get(ride.id);

  const rideType = RIDE_TYPES.find((r) => r.id === ride.ride_type) || RIDE_TYPES[1];

  let stops = [];
  try {
    stops = JSON.parse(ride.stops_json || '[]');
  } catch {
    stops = [];
  }

  let declinedBy = [];
  try {
    declinedBy = JSON.parse(ride.declined_by_json || '[]');
  } catch {
    declinedBy = [];
  }

  return {
    id: ride.id,
    riderId: ride.rider_id,
    driverId: ride.driver_id,
    rider: rider
      ? {
          id: rider.id,
          name: rider.name,
          email: rider.email,
          phone: rider.phone || '',
          avatarUrl: rider.avatar_url || '',
          emergencyContactName: rider.emergency_contact_name || '',
          emergencyContactPhone: rider.emergency_contact_phone || '',
        }
      : null,
    driver,
    pickup: {
      address: ride.pickup_address,
      lat: Number(ride.pickup_lat),
      lng: Number(ride.pickup_lng),
    },
    dropoff: {
      address: ride.dropoff_address,
      lat: Number(ride.dropoff_lat),
      lng: Number(ride.dropoff_lng),
    },
    stops,
    rideType: ride.ride_type,
    rideTypeName: rideType.name,
    status: ride.status,
    distanceKm: Number(ride.distance_km),
    durationMin: Number(ride.duration_min),
    baseFare: Number(ride.base_fare),
    distanceFare: Number(ride.distance_fare),
    stopsFee: Number(ride.stops_fee),
    surgeMultiplier: Number(ride.surge_multiplier),
    promoCode: ride.promo_code || '',
    discountAmount: Number(ride.discount_amount),
    cancellationFee: Number(ride.cancellation_fee),
    estimatedFare: Number(ride.estimated_fare),
    finalFare: Number(ride.final_fare),
    paymentMethodId: ride.payment_method_id || '',
    paymentMethodType: ride.payment_method_type || 'card',
    paymentStatus: ride.payment_status,
    payment: payment
      ? {
          id: payment.id,
          amount: Number(payment.amount),
          currency: payment.currency,
          method: payment.method,
          status: payment.status,
          provider: payment.provider,
          stripePaymentIntentId: payment.stripe_payment_intent_id,
          receiptNumber: payment.receipt_number,
          createdAt: payment.created_at,
        }
      : null,
    rating: rating
      ? {
          id: rating.id,
          stars: Number(rating.stars),
          comment: rating.comment || '',
          tags: (() => {
            try {
              return JSON.parse(rating.tags_json || '[]');
            } catch {
              return [];
            }
          })(),
          createdAt: rating.created_at,
        }
      : null,
    declinedBy,
    cancelledBy: ride.cancelled_by || '',
    cancelReason: ride.cancel_reason || '',
    driverLat: ride.driver_lat !== null && ride.driver_lat !== undefined ? Number(ride.driver_lat) : null,
    driverLng: ride.driver_lng !== null && ride.driver_lng !== undefined ? Number(ride.driver_lng) : null,
    etaMin: Number(ride.eta_min || 0),
    otp: ride.otp || '',
    createdAt: ride.created_at,
    acceptedAt: ride.accepted_at,
    startedAt: ride.started_at,
    completedAt: ride.completed_at,
    cancelledAt: ride.cancelled_at,
  };
}

module.exports = { formatRide };
