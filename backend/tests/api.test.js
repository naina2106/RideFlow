const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

const tmpDb = path.join(os.tmpdir(), `rideflow-test-${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDb;
process.env.JWT_SECRET = 'test_secret_key';

const { createApp } = require('../src/server');
const { closeDb } = require('../src/db/database');
const { stopSimulation } = require('../src/services/simulation');

let server;
let baseUrl;
let riderToken;
let driverToken;
let adminToken;
let createdRideId;

test.before(async () => {
  const appObj = createApp();
  server = appObj.server;
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (createdRideId) stopSimulation(createdRideId);
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  try {
    fs.unlinkSync(tmpDb);
    fs.unlinkSync(`${tmpDb}-wal`);
    fs.unlinkSync(`${tmpDb}-shm`);
  } catch {
    // ignore cleanup errors
  }
});

async function api(urlPath, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

test('health endpoint returns ok', async () => {
  const res = await api('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'ok');
});

test('demo rider, driver, and admin login work', async () => {
  const r = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'rider@rideflow.app', password: 'password123' },
  });
  assert.equal(r.status, 200);
  riderToken = r.data.token;

  const d = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'driver@rideflow.app', password: 'password123' },
  });
  assert.equal(d.status, 200);
  driverToken = d.data.token;

  const a = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@rideflow.app', password: 'password123' },
  });
  assert.equal(a.status, 200);
  adminToken = a.data.token;
});

test('fare estimate supports multi-stop and promo codes', async () => {
  const res = await api('/api/rides/fare-estimate', {
    method: 'POST',
    body: {
      pickup: { address: 'MG Road', lat: 12.9756, lng: 77.6066 },
      stops: [{ address: 'Indiranagar', lat: 12.9784, lng: 77.6408 }],
      dropoff: { address: 'Whitefield', lat: 12.9855, lng: 77.7364 },
      promoCode: 'RIDE20',
    },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.estimates.length, 5);
  assert.ok(res.data.estimates[1].stopsFee > 0);
  assert.ok(res.data.estimates[1].discountAmount > 0);
});

test('full ride lifecycle: book -> accept -> status -> pay -> receipt -> rate', async () => {
  // Book ride
  const book = await api('/api/rides', {
    method: 'POST',
    token: riderToken,
    body: {
      pickup: { address: 'MG Road', lat: 12.9756, lng: 77.6066 },
      dropoff: { address: 'Koramangala', lat: 12.9352, lng: 77.6245 },
      stops: [{ address: 'Cubbon Park', lat: 12.9763, lng: 77.5929 }],
      rideType: 'comfort',
      promoCode: 'RIDE20',
    },
  });
  assert.equal(book.status, 201);
  createdRideId = book.data.ride.id;
  assert.equal(book.data.ride.status, 'requested');

  // Driver sees it in available rides
  const avail = await api('/api/rides/available', { token: driverToken });
  assert.equal(avail.status, 200);
  assert.ok(avail.data.rides.some((r) => r.id === createdRideId));

  // Driver accepts
  const acc = await api(`/api/rides/${createdRideId}/accept`, {
    method: 'POST',
    token: driverToken,
  });
  assert.equal(acc.status, 200);
  assert.equal(acc.data.ride.status, 'accepted');

  // Progress ride statuses
  for (const status of ['arriving', 'in_progress', 'completed']) {
    const upd = await api(`/api/rides/${createdRideId}/status`, {
      method: 'POST',
      token: driverToken,
      body: { status },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.ride.status, status);
  }

  // Pay via simulated Stripe
  const pay = await api(`/api/rides/${createdRideId}/pay`, {
    method: 'POST',
    token: riderToken,
    body: { method: 'card', tip: 25 },
  });
  assert.equal(pay.status, 200);
  assert.equal(pay.data.ride.paymentStatus, 'paid');
  assert.ok(pay.data.payment.receiptNumber.startsWith('RF-'));

  // Receipt HTML
  const receipt = await api(`/api/rides/${createdRideId}/receipt?format=html`, {
    token: riderToken,
  });
  assert.equal(receipt.status, 200);
  assert.ok(String(receipt.data).includes('RideFlow'));

  // Rate driver
  const rate = await api(`/api/rides/${createdRideId}/rating`, {
    method: 'POST',
    token: riderToken,
    body: { stars: 5, comment: 'Excellent ride!', tags: ['Punctual'] },
  });
  assert.equal(rate.status, 201);
  assert.equal(rate.data.rating.stars, 5);
});

test('SOS alert and support ticket workflow with admin reply', async () => {
  const sos = await api('/api/meta/sos', {
    method: 'POST',
    token: riderToken,
    body: { lat: 12.9716, lng: 77.5946, locationLabel: 'MG Road' },
  });
  assert.equal(sos.status, 201);
  assert.equal(sos.data.alert.status, 'active');

  const ticket = await api('/api/meta/support/tickets', {
    method: 'POST',
    token: riderToken,
    body: {
      category: 'Lost Item',
      subject: 'Left umbrella in cab',
      description: 'Blue umbrella in the back seat.',
    },
  });
  assert.equal(ticket.status, 201);

  const reply = await api(`/api/meta/support/tickets/${ticket.data.ticket.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'resolved', adminResponse: 'Driver found it and will return it!' },
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.data.ticket.status, 'resolved');
});
