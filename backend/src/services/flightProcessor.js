/**
 * Flight Processor Service
 * Polls flight data feed, detects delays, triggers cascade updates.
 */

const { pool } = require('../db');
const { cascadeManifestShift } = require('./cascadeEngine');
const { notifyAdminBroadcast, notifyDriver } = require('./websocketEmitter');

// Offset config (minutes) — admin-editable at runtime via DB
const DEFAULT_OFFSETS = {
  Sedan: 15,
  PassengerVan: 45,
  LuggageVan: 45,
};

// In-memory watch registry: flightNumber → { lastDelayMinutes, pollerHandle }
const watchedFlights = new Map();

const POLL_INTERVAL_MS = 90_000;
const DELAY_DEBOUNCE_MIN = 5; // only cascade if shift differs by ≥5 min

/**
 * Register a flight number for continuous polling.
 * Called when a GroupManifest is created with a FlightFeed reference.
 */
async function watchFlight(flightNumber) {
  if (watchedFlights.has(flightNumber)) return;

  const handle = setInterval(() => pollFlight(flightNumber), POLL_INTERVAL_MS);
  watchedFlights.set(flightNumber, { lastDelayMinutes: 0, handle });

  // Immediate first poll
  await pollFlight(flightNumber);
}

function unwatchFlight(flightNumber) {
  const entry = watchedFlights.get(flightNumber);
  if (entry) {
    clearInterval(entry.handle);
    watchedFlights.delete(flightNumber);
  }
}

/**
 * Core poll logic. Fetches flight status, compares to stored baseline,
 * and triggers cascade if delay delta is significant.
 */
async function pollFlight(flightNumber) {
  try {
    const payload = await fetchFlightStatus(flightNumber);

    const { rows } = await pool.query(
      `SELECT id, delay_minutes, scheduled_arrival
       FROM flight_feeds WHERE flight_number = $1 LIMIT 1`,
      [flightNumber]
    );

    if (!rows.length) return;
    const feed = rows[0];
    const prevDelay = feed.delay_minutes || 0;
    const newDelay = payload.delayMinutes || 0;

    // Update feed record with latest data
    await pool.query(
      `UPDATE flight_feeds
       SET status = $1, delay_minutes = $2, actual_arrival = $3,
           terminal = $4, gate = $5, last_polled_at = NOW()
       WHERE id = $6`,
      [payload.status, newDelay, payload.actualArrival,
       payload.terminal, payload.gate, feed.id]
    );

    // Check debounce threshold before cascading
    if (Math.abs(newDelay - prevDelay) < DELAY_DEBOUNCE_MIN) return;

    // Cascade shift to all linked manifests
    const offsets = await getPickupOffsets();
    await cascadeManifestShift(feed.id, payload, offsets);

    // Notify admin dashboard via WebSocket
    notifyAdminBroadcast('FLIGHT_DELAY_CASCADE', {
      flightNumber,
      prevDelayMinutes: prevDelay,
      newDelayMinutes: newDelay,
      flightStatus: payload.status,
    });

    // Update watcher state
    watchedFlights.get(flightNumber).lastDelayMinutes = newDelay;
  } catch (err) {
    console.error(`[FlightProcessor] pollFlight ${flightNumber}:`, err.message);
  }
}

/**
 * Fetch from FlightAware (or mock). Replace FLIGHTAWARE_API_KEY env var.
 */
async function fetchFlightStatus(flightNumber) {
  if (process.env.USE_MOCK_FLIGHT_API === 'true') {
    return mockFlightPayload(flightNumber);
  }

  const res = await fetch(
    `https://aeroapi.flightaware.com/aeroapi/flights/${encodeURIComponent(flightNumber)}`,
    {
      headers: {
        'x-apikey': process.env.FLIGHTAWARE_API_KEY,
        'Accept': 'application/json',
      },
    }
  );

  if (!res.ok) throw new Error(`FlightAware HTTP ${res.status}`);

  const data = await res.json();
  const flight = data.flights?.[0];
  if (!flight) throw new Error('No flight data in response');

  return normalizeFlightAwarePayload(flight);
}

function normalizeFlightAwarePayload(flight) {
  const scheduled = new Date(flight.scheduled_in);
  const actual = flight.actual_in ? new Date(flight.actual_in) : null;
  const delayMinutes = actual
    ? Math.round((actual - scheduled) / 60_000)
    : flight.arrival_delay
    ? Math.round(flight.arrival_delay / 60)
    : 0;

  return {
    status: mapFlightStatus(flight.status),
    scheduledArrival: scheduled,
    actualArrival: actual,
    delayMinutes: Math.max(0, delayMinutes),
    terminal: flight.terminal_destination || null,
    gate: flight.gate_destination || null,
  };
}

function mapFlightStatus(raw) {
  const s = (raw || '').toLowerCase();
  if (s.includes('arrived') || s.includes('landed')) return 'Landed';
  if (s.includes('cancel')) return 'Cancelled';
  if (s.includes('divert')) return 'Diverted';
  if (s.includes('delay')) return 'Delayed';
  if (s.includes('en route') || s.includes('active')) return 'Active';
  return 'Scheduled';
}

// ── MOCK ────────────────────────────────────────────────────
const mockState = new Map();

function mockFlightPayload(flightNumber) {
  if (!mockState.has(flightNumber)) {
    mockState.set(flightNumber, { delayMinutes: 0, status: 'Scheduled' });
  }
  const s = mockState.get(flightNumber);
  return {
    status: s.status,
    scheduledArrival: new Date(),
    actualArrival: s.status === 'Landed' ? new Date() : null,
    delayMinutes: s.delayMinutes,
    terminal: '1',
    gate: 'A12',
  };
}

/** Called by POST /api/flights/simulate-delay (dev only) */
function injectMockDelay(flightNumber, delayMinutes, status = 'Delayed') {
  mockState.set(flightNumber, { delayMinutes, status });
  return pollFlight(flightNumber);
}

async function getPickupOffsets() {
  try {
    const { rows } = await pool.query(
      `SELECT vehicle_type, offset_minutes FROM pickup_offsets`
    );
    const map = {};
    rows.forEach(r => { map[r.vehicle_type] = r.offset_minutes; });
    return { ...DEFAULT_OFFSETS, ...map };
  } catch {
    return DEFAULT_OFFSETS;
  }
}

module.exports = { watchFlight, unwatchFlight, injectMockDelay, pollFlight };
