# RideFlow — Full-Stack Cab Booking App (Uber Clone)

A complete, zero-config, runnable full-stack ride-hailing application built with:

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Leaflet / OpenStreetMap, Socket.IO Client
- **Backend:** Node.js, Express.js, Socket.IO, built-in SQLite (`node:sqlite`), JWT + `bcryptjs`
- **Payments:** Simulated Stripe Checkout out of the box (Card, UPI, Wallet + Driver Tips) with an optional live Stripe hook (`STRIPE_SECRET_KEY`)
- **Database Migration Ready:** Includes [backend/sql/schema.postgres.sql](backend/sql/schema.postgres.sql) for PostgreSQL / Supabase

---

## Quick Start

Open **two terminals** inside this folder:

### 1. Start the Express + Socket.IO Backend (Port `5000`)
```bash
npm run dev:backend
```
The database (`backend/data/rideflow.db`) initializes and seeds automatically on first boot!

### 2. Start the Next.js Frontend (Port `3000`)
```bash
npm run dev:frontend
```
Open **http://localhost:3000** in your browser.

### 3. Run Backend Integration Tests
```bash
npm run test:backend
```

---

## Demo Accounts (Password for all: `password123`)

| Role   | Email                   | Access                                               |
| ------ | ----------------------- | ---------------------------------------------------- |
| Rider  | `rider@rideflow.app`    | Book rides, multi-stop, promos, track, pay, rate, SOS |
| Driver | `driver@rideflow.app`   | Online/offline, accept/decline rides, live GPS, earnings |
| Admin  | `admin@rideflow.app`    | Respond to support tickets & view SOS safety logs    |

You can also **sign up** new rider or driver accounts directly on `/auth`, or switch between Rider & Driver mode from the top navigation bar.

---

## Active Promo Codes
- `RIDE20` — 20% off (up to ₹120, min fare ₹100)
- `WELCOME50` — 50% off (up to ₹150, min fare ₹80)
- `FLAT100` — Flat ₹100 off (min fare ₹300)
- `WEEKEND15` — 15% off (up to ₹90, min fare ₹90)

---

## All 13 Use Cases Implemented

1. **User Registration & Authentication** — `/auth` (JWT + bcrypt, role-based Rider/Driver/Admin + 1-click demo login)
2. **User Profile Management** — `/profile` (avatar picker, name, phone, emergency SOS contact, vehicle details, add/remove/default payment methods)
3. **Booking a Ride** — `/rider` (searchable presets + pin-on-map pickup/drop-off, 5 ride types)
4. **Real-Time GPS Tracking** — Socket.IO `ride:driver_location` updates + animated cab marker & ETA
5. **Ride Fare Estimation** — Haversine road-adjusted distance + base + per-km/min + multi-stop + demand multiplier
6. **Payment Processing (Stripe)** — Stripe-style checkout modal (Card, UPI, Wallet, driver tips) with optional live Stripe SDK
7. **Ride History & Receipts** — `/history` (view, print/PDF, or download formatted HTML receipts)
8. **Cancelling a Ride** — Fee policy calculated by ride state & elapsed time
9. **Ratings & Reviews** — 1–5 star modal with compliment tags updating driver average ratings
10. **Multi-Stop Ride Option** — Add up to 4 intermediate stops with updated route polyline & pricing
11. **Promo Codes & Discounts** — Live promo validation with clickable discount chips
12. **Emergency SOS Feature** — Floating SOS button logging live GPS & notifying emergency contacts
13. **Customer Support & Help Center** — `/support` (submit tickets by category + Admin review & resolution console)

---

## Project Structure

```text
cab_booking/
├── backend/
│   ├── sql/schema.postgres.sql     # PostgreSQL / Supabase migration schema
│   ├── src/
│   │   ├── config/env.js
│   │   ├── db/
│   │   │   ├── database.js         # node:sqlite schema & connection
│   │   │   └── seed.js             # Demo users, drivers, promos, rides
│   │   ├── routes/
│   │   │   ├── auth.js             # /api/auth/*
│   │   │   ├── profile.js          # /api/profile/*
│   │   │   ├── rides.js            # /api/rides/* (book, track, pay, receipt, rate)
│   │   │   ├── drivers.js          # /api/drivers/*
│   │   │   └── support.js          # /api/meta/* (locations, promos, SOS, tickets, notifications)
│   │   ├── services/
│   │   │   ├── notifications.js
│   │   │   └── simulation.js       # Smooth real-time GPS driver simulation
│   │   ├── utils/
│   │   │   ├── auth.js
│   │   │   ├── fare.js
│   │   │   ├── locations.js
│   │   │   └── rideFormatter.js
│   │   └── server.js               # Express + Socket.IO entrypoint
│   └── tests/api.test.js           # Node built-in integration test suite
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx            # Landing page
        │   ├── auth/page.tsx       # Login / Sign Up + 1-click Demo
        │   ├── rider/page.tsx      # Booking Map, Multi-Stop, Live Tracking, SOS
        │   ├── driver/page.tsx     # Driver Dashboard, Requests, Earnings
        │   ├── history/page.tsx    # Ride History & Downloadable Receipts
        │   ├── profile/page.tsx    # Profile & Saved Payment Methods
        │   └── support/page.tsx    # Help Center & Admin Ticket Console
        ├── components/
        │   ├── AuthContext.tsx
        │   ├── MapCanvas.tsx
        │   ├── Navbar.tsx
        │   ├── PaymentModal.tsx
        │   ├── RatingModal.tsx
        │   └── SosModal.tsx
        └── lib/
            ├── api.ts
            ├── socket.ts
            └── types.ts
```

---

## Optional Production Upgrades (Clerk, Supabase, Google Maps, Live Stripe)

Copy `.env.example` to `.env` in both `backend/` and `frontend/`:
- **Live Stripe:** Set `STRIPE_SECRET_KEY=sk_test_...` in `backend/.env` — `/api/rides/:id/pay` automatically creates a real Stripe `PaymentIntent` instead of the simulated reference.
- **PostgreSQL / Supabase:** Run `backend/sql/schema.postgres.sql` inside Supabase SQL Editor and set `DATABASE_URL`.
- **Google Maps:** Swap the Leaflet `tileLayer` in `frontend/src/components/MapCanvas.tsx` with `@react-google-maps/api` using `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
- **Clerk Auth:** Replace `AuthContext.tsx` and `backend/src/utils/auth.js` JWT check with `@clerk/nextjs` and `@clerk/express`.
