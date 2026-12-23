const RIDE_TYPES = [
  {
    id: 'moto',
    name: 'RideFlow Moto',
    tagline: 'Zippy 2-wheeler for solo trips',
    seats: 1,
    baseFare: 25,
    perKm: 9,
    perMin: 1,
    speedKmh: 34,
    etaBoost: 1,
    icon: 'bike',
  },
  {
    id: 'economy',
    name: 'RideFlow Go',
    tagline: 'Affordable everyday AC hatchbacks',
    seats: 4,
    baseFare: 50,
    perKm: 14,
    perMin: 1.5,
    speedKmh: 28,
    etaBoost: 2,
    icon: 'car',
  },
  {
    id: 'comfort',
    name: 'RideFlow Sedan',
    tagline: 'Top-rated sedans with extra legroom',
    seats: 4,
    baseFare: 75,
    perKm: 18,
    perMin: 2,
    speedKmh: 30,
    etaBoost: 3,
    icon: 'sedan',
  },
  {
    id: 'xl',
    name: 'RideFlow XL',
    tagline: 'Spacious SUVs for groups & luggage',
    seats: 6,
    baseFare: 110,
    perKm: 24,
    perMin: 2.5,
    speedKmh: 27,
    etaBoost: 4,
    icon: 'suv',
  },
  {
    id: 'premier',
    name: 'RideFlow Black',
    tagline: 'Executive rides for special moments',
    seats: 4,
    baseFare: 160,
    perKm: 32,
    perMin: 3.5,
    speedKmh: 31,
    etaBoost: 5,
    icon: 'crown',
  },
];

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculates total road-adjusted distance (1.28x straight line factor for urban roads)
 * across pickup -> optional stops -> dropoff.
 */
function calculateRouteDistanceKm(pickup, stops = [], dropoff) {
  const points = [pickup, ...(Array.isArray(stops) ? stops : []), dropoff];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const seg = haversineKm(
      Number(points[i].lat),
      Number(points[i].lng),
      Number(points[i + 1].lat),
      Number(points[i + 1].lng)
    );
    total += seg;
  }
  const roadAdjusted = Math.max(0.8, total * 1.28);
  return Math.round(roadAdjusted * 100) / 100;
}

function getSurgeMultiplier(activeDemandCount = 0) {
  const hour = new Date().getHours();
  let multiplier = 1.0;
  // Mild peak-hour pricing simulation
  if ((hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 21)) {
    multiplier = 1.2;
  }
  if (activeDemandCount >= 5) {
    multiplier = Math.min(1.8, multiplier + 0.25);
  }
  return Math.round(multiplier * 100) / 100;
}

function applyPromo(subtotal, promo) {
  if (!promo || !promo.active) return 0;
  if (promo.min_fare && subtotal < promo.min_fare) return 0;
  let discount = 0;
  if (promo.discount_type === 'percent') {
    discount = (subtotal * Number(promo.discount_value)) / 100;
    if (promo.max_discount && Number(promo.max_discount) > 0) {
      discount = Math.min(discount, Number(promo.max_discount));
    }
  } else {
    discount = Number(promo.discount_value);
  }
  return Math.round(Math.min(discount, subtotal - 10) * 100) / 100;
}

function calculateFare({
  pickup,
  stops = [],
  dropoff,
  rideTypeId = 'economy',
  promo = null,
  activeDemandCount = 0,
}) {
  const rideType = RIDE_TYPES.find((r) => r.id === rideTypeId) || RIDE_TYPES[1];
  const distanceKm = calculateRouteDistanceKm(pickup, stops, dropoff);
  const durationMin = Math.max(
    4,
    Math.round((distanceKm / rideType.speedKmh) * 60 + stops.length * 3)
  );
  const stopsFee = stops.length * 35;
  const surgeMultiplier = getSurgeMultiplier(activeDemandCount);

  const baseFare = rideType.baseFare;
  const distanceFare = Math.round(distanceKm * rideType.perKm + durationMin * rideType.perMin);
  const rawSubtotal = (baseFare + distanceFare + stopsFee) * surgeMultiplier;
  const subtotal = Math.round(rawSubtotal);
  const discountAmount = Math.max(0, Math.round(applyPromo(subtotal, promo)));
  const totalFare = Math.max(25, subtotal - discountAmount);

  return {
    rideType,
    distanceKm,
    durationMin,
    etaMin: rideType.etaBoost + Math.floor(Math.random() * 2),
    baseFare,
    distanceFare,
    stopsFee,
    surgeMultiplier,
    subtotal,
    discountAmount,
    totalFare,
  };
}

function calculateCancellationFee(ride) {
  if (!ride) return 0;
  if (ride.status === 'requested') return 0;
  if (ride.status === 'accepted') {
    const acceptedAt = ride.accepted_at ? new Date(ride.accepted_at).getTime() : Date.now();
    const minutesElapsed = (Date.now() - acceptedAt) / 60000;
    return minutesElapsed > 2 ? 40 : 0;
  }
  if (ride.status === 'arriving') return 50;
  if (ride.status === 'in_progress') {
    return Math.max(75, Math.round((ride.estimated_fare || 150) * 0.5));
  }
  return 0;
}

module.exports = {
  RIDE_TYPES,
  haversineKm,
  calculateRouteDistanceKm,
  getSurgeMultiplier,
  applyPromo,
  calculateFare,
  calculateCancellationFee,
};
