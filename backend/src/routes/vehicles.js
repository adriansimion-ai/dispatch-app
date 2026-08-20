/**
 * Vehicle & Driver Routes
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/firewall');

// ── VEHICLES ─────────────────────────────────────────────────

/** GET /api/vehicles — full fleet list */
router.get('/', authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT v.*,
            d.full_name AS driver_name,
            (SELECT COUNT(*) FROM trips t WHERE t.vehicle_id = v.id AND t.status NOT IN ('Completed','Cancelled')) AS active_trip_count
     FROM vehicles v
     LEFT JOIN drivers d ON d.id = v.current_driver_id
     ORDER BY v.type, v.fleet_id`
  );
  res.json(rows);
});

/** POST /api/vehicles — provision new vehicle (admin only) */
router.post('/', authenticate, requireAdmin, async (req, res) => {
  const { type, fleetId, licensePlate, seatingCapacity, bagPieceCapacity } = req.body;

  const validTypes = ['Sedan', 'PassengerVan', 'LuggageVan'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: `type must be one of: ${validTypes.join(', ')}` });
  }
  if (!fleetId || !licensePlate) {
    return res.status(400).json({ error: 'fleetId and licensePlate are required' });
  }

  const { rows } = await pool.query(
    `INSERT INTO vehicles (type, fleet_id, license_plate, seating_capacity, bag_piece_capacity, is_active)
     VALUES ($1, $2, $3, $4, $5, true)
     RETURNING *`,
    [type, fleetId.toUpperCase(), licensePlate.toUpperCase(),
     seatingCapacity || null, bagPieceCapacity || null]
  );

  res.status(201).json(rows[0]);
});

/** PATCH /api/vehicles/:id — update vehicle properties */
router.patch('/:id', authenticate, requireAdmin, async (req, res) => {
  const { licensePlate, seatingCapacity, bagPieceCapacity, isActive } = req.body;

  const updates = [];
  const values = [];
  let idx = 1;

  if (licensePlate !== undefined) {
    updates.push(`license_plate = $${idx++}`);
    values.push(licensePlate.toUpperCase());
  }
  if (seatingCapacity !== undefined) {
    updates.push(`seating_capacity = $${idx++}`);
    values.push(seatingCapacity);
  }
  if (bagPieceCapacity !== undefined) {
    updates.push(`bag_piece_capacity = $${idx++}`);
    values.push(bagPieceCapacity);
  }
  if (isActive !== undefined) {
    updates.push(`is_active = $${idx++}`);
    values.push(isActive);
  }

  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });

  values.push(req.params.id);
  const { rows } = await pool.query(
    `UPDATE vehicles SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${idx} RETURNING *`,
    values
  );

  if (!rows.length) return res.status(404).json({ error: 'Vehicle not found' });
  res.json(rows[0]);
});

// ── DRIVERS ───────────────────────────────────────────────────

/** POST /api/drivers — register driver (admin only) */
router.post('/drivers', authenticate, requireAdmin, async (req, res) => {
  const { fullName, phoneNumber, email, licenseNumber } = req.body;

  const { rows } = await pool.query(
    `INSERT INTO drivers (full_name, phone_number, email, license_number, is_available)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id, full_name, email, license_number, is_available, created_at`,
    // Phone is stored but never returned to non-admin. Column-level exclusion here:
    [fullName, phoneNumber, email, licenseNumber]
  );

  res.status(201).json(rows[0]);
});

/** GET /api/drivers/:id/trip — driver's current active trip (firewall: own trip only) */
router.get('/drivers/:id/trip', authenticate, async (req, res) => {
  // Drivers may only query their own ID
  if (req.user.role === 'driver' && req.user.driverId !== req.params.id) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { rows } = await pool.query(
    `SELECT t.id, t.trip_code, t.manifest_id, t.origin, t.destination,
            t.destination_coords[0] AS dest_lat, t.destination_coords[1] AS dest_lng,
            t.scheduled_pickup, t.adjusted_pickup, t.passenger_count, t.bag_count,
            t.meet_greet_sign, t.status, t.notes, t.flag_reason,
            v.fleet_id, v.type AS vehicle_type, v.license_plate,
            v.seating_capacity, v.bag_piece_capacity,
            f.flight_number, f.status AS flight_status, f.delay_minutes,
            f.actual_arrival, f.scheduled_arrival, f.terminal, f.gate
     FROM trips t
     JOIN vehicles v ON v.id = t.vehicle_id
     JOIN group_manifests m ON m.id = t.manifest_id
     JOIN flight_feeds f ON f.id = m.flight_feed_id
     WHERE t.driver_id = $1 AND t.status NOT IN ('Completed','Cancelled')
     ORDER BY COALESCE(t.adjusted_pickup, t.scheduled_pickup) ASC
     LIMIT 1`,
    [req.params.id]
  );

  // Firewall: response intentionally excludes all passenger contact data
  if (!rows.length) return res.json(null);
  res.json(rows[0]);
});

/** PUT /api/drivers/:id/availability */
router.put('/drivers/:id/availability', authenticate, requireAdmin, async (req, res) => {
  const { isAvailable } = req.body;
  const { rows } = await pool.query(
    `UPDATE drivers SET is_available = $1 WHERE id = $2
     RETURNING id, full_name, is_available`,
    [isAvailable, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Driver not found' });
  res.json(rows[0]);
});

module.exports = router;
