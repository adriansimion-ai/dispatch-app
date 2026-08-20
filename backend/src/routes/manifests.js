/**
 * Manifest & Trip Routes
 * All write operations are admin-only.
 * Driver GET is firewall-scoped (no PII in response).
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { authenticate, requireAdmin, applyFirewall, ownTripOnly } = require('../middleware/firewall');
const { watchFlight } = require('../services/flightProcessor');
const { forceManifestCascade } = require('../services/cascadeEngine');

// ── MANIFESTS ────────────────────────────────────────────────

/** GET /api/manifests — admin: all manifests with linked trips */
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT m.*,
            f.flight_number, f.status AS flight_status, f.delay_minutes,
            f.actual_arrival, f.scheduled_arrival,
            (SELECT COUNT(*) FROM trips t WHERE t.manifest_id = m.id) AS trip_count
     FROM group_manifests m
     LEFT JOIN flight_feeds f ON f.id = m.flight_feed_id
     ORDER BY m.scheduled_arrival ASC`
  );
  res.json(rows);
});

/** POST /api/manifests — create manifest and link flight feed */
router.post('/', authenticate, requireAdmin, async (req, res) => {
  const {
    flightNumber, flightOrigin, arrivalAirport,
    scheduledArrival, totalPassengers, totalBagCount, notes
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Upsert flight feed
    const feedResult = await client.query(
      `INSERT INTO flight_feeds (flight_number, origin_iata, destination_iata, scheduled_arrival, status, data_source)
       VALUES ($1, $2, $3, $4, 'Scheduled', 'FlightAware')
       ON CONFLICT (flight_number, scheduled_arrival::date)
       DO UPDATE SET scheduled_arrival = EXCLUDED.scheduled_arrival
       RETURNING id`,
      [flightNumber, flightOrigin, arrivalAirport, scheduledArrival]
    );
    const feedId = feedResult.rows[0].id;

    // Generate manifest code
    const { rows: seq } = await client.query(
      `SELECT nextval('manifest_code_seq') AS n`
    );
    const manifestCode = `GM-${new Date().getFullYear()}-${String(seq[0].n).padStart(4, '0')}`;

    const { rows: manifests } = await client.query(
      `INSERT INTO group_manifests
         (manifest_code, flight_feed_id, arrival_airport, scheduled_arrival,
          total_passengers, total_bag_count, notes, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'Confirmed')
       RETURNING *`,
      [manifestCode, feedId, arrivalAirport, scheduledArrival,
       totalPassengers, totalBagCount, notes]
    );

    await client.query('COMMIT');

    // Begin polling this flight
    watchFlight(flightNumber).catch(console.error);

    res.status(201).json(manifests[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

/** GET /api/manifests/:id — manifest with all linked trips */
router.get('/:id', authenticate, async (req, res) => {
  const { rows: manifests } = await pool.query(
    `SELECT m.*, f.flight_number, f.status AS flight_status,
            f.delay_minutes, f.actual_arrival, f.terminal, f.gate
     FROM group_manifests m
     LEFT JOIN flight_feeds f ON f.id = m.flight_feed_id
     WHERE m.id = $1`,
    [req.params.id]
  );
  if (!manifests.length) return res.status(404).json({ error: 'Manifest not found' });

  const { rows: trips } = await pool.query(
    `SELECT t.*, v.fleet_id, v.type AS vehicle_type, v.license_plate,
            v.seating_capacity, v.bag_piece_capacity,
            d.full_name AS driver_name
     FROM trips t
     JOIN vehicles v ON v.id = t.vehicle_id
     LEFT JOIN drivers d ON d.id = t.driver_id
     WHERE t.manifest_id = $1
     ORDER BY t.scheduled_pickup ASC`,
    [req.params.id]
  );

  res.json({ ...manifests[0], trips });
});

/** PATCH /api/manifests/:id/cascade — admin force-shift all linked trips */
router.patch('/:id/cascade', authenticate, requireAdmin, async (req, res) => {
  const { shiftMinutes } = req.body;
  if (typeof shiftMinutes !== 'number') {
    return res.status(400).json({ error: 'shiftMinutes (integer) required' });
  }

  const count = await forceManifestCascade(req.params.id, shiftMinutes);
  res.json({ shifted: count, shiftMinutes });
});

// ── TRIPS ────────────────────────────────────────────────────

/** GET /api/trips/active — all non-completed trips for Gantt board */
router.get('/trips/active', authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.*,
            v.fleet_id, v.type AS vehicle_type, v.license_plate,
            d.full_name AS driver_name,
            f.flight_number, f.status AS flight_status, f.delay_minutes,
            f.actual_arrival, f.terminal, f.gate,
            m.manifest_code
     FROM trips t
     JOIN vehicles v ON v.id = t.vehicle_id
     LEFT JOIN drivers d ON d.id = t.driver_id
     JOIN group_manifests m ON m.id = t.manifest_id
     JOIN flight_feeds f ON f.id = m.flight_feed_id
     WHERE t.status NOT IN ('Completed','Cancelled')
     ORDER BY COALESCE(t.adjusted_pickup, t.scheduled_pickup) ASC`
  );
  res.json(rows);
});

/** GET /api/trips/:id — single trip; driver scope enforced by firewall */
router.get('/trips/:id', authenticate, applyFirewall, ownTripOnly, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.*,
            v.fleet_id, v.type AS vehicle_type, v.license_plate,
            v.seating_capacity, v.bag_piece_capacity,
            d.full_name AS driver_name,
            f.flight_number, f.status AS flight_status, f.delay_minutes,
            f.actual_arrival, f.terminal, f.gate,
            m.manifest_code
     FROM trips t
     JOIN vehicles v ON v.id = t.vehicle_id
     LEFT JOIN drivers d ON d.id = t.driver_id
     JOIN group_manifests m ON m.id = t.manifest_id
     JOIN flight_feeds f ON f.id = m.flight_feed_id
     WHERE t.id = $1`,
    [req.params.id]
  );

  if (!rows.length) return res.status(404).json({ error: 'Trip not found' });

  const trip = rows[0];

  // Scope guard: drivers may only see their own trip
  if (req.user.role === 'driver' && trip.driver_id !== req.scopedDriverId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Admin also gets passenger refs
  if (req.user.role === 'admin') {
    const { rows: pax } = await pool.query(
      `SELECT id, full_name, phone, email, is_vip, sms_opt_in
       FROM passenger_refs WHERE trip_id = $1`,
      [req.params.id]
    );
    trip.passengers = pax;
  }

  res.json(trip);
});

/** POST /api/trips — create trip and link to manifest + vehicle */
router.post('/trips', authenticate, requireAdmin, async (req, res) => {
  const {
    manifestId, vehicleId, driverId,
    origin, destination, destinationLat, destinationLng,
    scheduledPickup, passengerCount, bagCount, meetGreetSign, notes
  } = req.body;

  const { rows: seq } = await pool.query(`SELECT nextval('trip_code_seq') AS n`);
  const tripCode = `TRP-${new Date().getFullYear()}-${String(seq[0].n).padStart(4, '0')}`;

  const { rows } = await pool.query(
    `INSERT INTO trips
       (trip_code, manifest_id, vehicle_id, driver_id,
        origin, destination, destination_coords,
        scheduled_pickup, passenger_count, bag_count,
        meet_greet_sign, notes, status)
     VALUES ($1,$2,$3,$4,$5,$6,point($7,$8),$9,$10,$11,$12,$13,'Assigned')
     RETURNING *`,
    [tripCode, manifestId, vehicleId, driverId || null,
     origin, destination, destinationLat, destinationLng,
     scheduledPickup, passengerCount, bagCount, meetGreetSign, notes]
  );

  res.status(201).json(rows[0]);
});

/** PUT /api/trips/:id/status — admin updates trip status */
router.put('/trips/:id/status', authenticate, requireAdmin, async (req, res) => {
  const { status } = req.body;
  const valid = ['Assigned','EnRoute','OnSite','Completed','Cancelled','NoShow'];
  if (!valid.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Must be one of: ${valid.join(', ')}` });
  }

  const extra = status === 'Completed' ? ', completed_at = NOW()' : '';
  const { rows } = await pool.query(
    `UPDATE trips SET status = $1${extra}, updated_at = NOW()
     WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );

  if (!rows.length) return res.status(404).json({ error: 'Trip not found' });
  res.json(rows[0]);
});

module.exports = router;
