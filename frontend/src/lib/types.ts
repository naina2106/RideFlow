export type UserRole = 'rider' | 'driver' | 'admin';

export interface DriverProfile {
  vehicleMake: string;
  vehicleModel: string;
  vehicleColor: string;
  plateNumber: string;
  vehicleType: string;
  licenseNumber?: string;
  isOnline: boolean;
  currentLat: number;
  currentLng: number;
  ratingAvg: number;
  ratingCount: number;
  totalEarnings: number;
  totalTrips: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarUrl: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  driverProfile?: DriverProfile;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentMethod {
  id: string;
  type: 'card' | 'upi' | 'wallet';
  label: string;
  brand: string;
  last4: string;
  upiId: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface LocationPoint {
  id?: string;
  name?: string;
  address: string;
  lat: number;
  lng: number;
}

export interface FareEstimate {
  rideTypeId: string;
  name: string;
  tagline: string;
  seats: number;
  icon: string;
  distanceKm: number;
  durationMin: number;
  etaMin: number;
  baseFare: number;
  distanceFare: number;
  stopsFee: number;
  surgeMultiplier: number;
  subtotal: number;
  discountAmount: number;
  totalFare: number;
  promoApplied: string;
}

export interface PromoCode {
  code: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxDiscount: number;
  minFare: number;
  discountAmount?: number;
}

export type RideStatus =
  | 'requested'
  | 'accepted'
  | 'arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface RidePayment {
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  provider: string;
  stripePaymentIntentId: string;
  receiptNumber: string;
  createdAt: string;
}

export interface RideRating {
  id: string;
  stars: number;
  comment: string;
  tags: string[];
  createdAt: string;
}

export interface Ride {
  id: string;
  riderId: string;
  driverId: string | null;
  rider: {
    id: string;
    name: string;
    email: string;
    phone: string;
    avatarUrl: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
  } | null;
  driver: {
    id: string;
    name: string;
    phone: string;
    avatarUrl: string;
    vehicleMake: string;
    vehicleModel: string;
    vehicleColor: string;
    plateNumber: string;
    ratingAvg: number;
    ratingCount: number;
    currentLat: number;
    currentLng: number;
  } | null;
  pickup: LocationPoint;
  dropoff: LocationPoint;
  stops: LocationPoint[];
  rideType: string;
  rideTypeName: string;
  status: RideStatus;
  distanceKm: number;
  durationMin: number;
  baseFare: number;
  distanceFare: number;
  stopsFee: number;
  surgeMultiplier: number;
  promoCode: string;
  discountAmount: number;
  cancellationFee: number;
  estimatedFare: number;
  finalFare: number;
  paymentMethodId: string;
  paymentMethodType: string;
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'waived';
  payment: RidePayment | null;
  rating: RideRating | null;
  cancelledBy: string;
  cancelReason: string;
  driverLat: number | null;
  driverLng: number | null;
  etaMin: number;
  otp: string;
  createdAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface NearbyDriver {
  id: string;
  name: string;
  avatarUrl: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleColor: string;
  plateNumber: string;
  vehicleType: string;
  isOnline: boolean;
  currentLat: number;
  currentLng: number;
  ratingAvg: number;
  ratingCount: number;
  totalTrips: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  rideId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  rideId: string | null;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminResponse: string;
  createdAt: string;
  updatedAt: string;
}
