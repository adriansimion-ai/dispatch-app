/**
 * Alert & SMS Routes
 * Drivers submit alerts → admin queue only. No passenger contact path exists.
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { authenticate, requireAdmin, requireDriver } = require('../middleware/firewall');
const { broadcastToTrip, emergencyBroadcast } = require('../services/smsGateway');
const { notifyAdminBroadcast } = require('../services/websocketEmitter');

// ── DISPATCH ALERTS ───────────────────────────────────────────

/** POST /api/alerts — driver submits structured flag to admin queue */
router.post('/', authenticate, requireDriver, async (req, res) => {
  const { tripId, alertType, message, severity } = req.body;

  const validTypes = ['NoShow','VehicleIssue','TrafficDelay','PassengerCancelled','Other'];
  if (!validTypes.includes(alertType)) {
    return res.status(400).json({ error: `alertType must be one of: ${validTypes.join(', ')}` });
  }

  // Verify the driver owns this trip (firewall)
  const { rows: trips } = await pool.query(
    `SELECT id FROM trips WHERE id = $1 AND driver_id = $2`,
    [tripId, req.user.driverId]
  );
  if (!trips.length) return res.status(403).json({ error: 'Trip not assigned to you' });

  const { rows } = await pool.query(
    `INSERT INTO dispatch_alerts (trip_id, driver_id, alert_type, message, severity)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [tripId, req.user.driverId, alertType, message, severity || 'High']
  );

  // Push to admin dashboard in real-time
  notifyAdminBroadcast('DRIVER_ALERT', {
    alertId: rows[0].id,
    tripId,
    alertType,
    severity: rows[0].severity,
    driverName: req.user.fullName,
  });

  res.status(201).json({ id: rows[0].id, received: true });
});

/** GET /api/alerts — admin: open alert queue */
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const { status } = req.query;
  const whereClause = status === 'open' ? 'AND a.is_resolved = false' : '';

  const { rows } = await pool.query(
    `SELECT a.*,
            t.trip_code, t.destination,
            d.full_name AS driver_name,
            v.fleet_id
     FROM dispatch_alerts a
     JOIN trips t ON t.id = a.trip_id
     JOIN drivers d ON d.id = a.driver_id
     JOIN vehicles v ON v.id = t.vehicle_id
     WHERE 1=1 ${whereClause}
     ORDER BY a.created_at DESC`
  );
  res.json(rows);
});

/** PATCH /api/alerts/:id/resolve — admin resolves alert */
router.patch('/:id/resolve', authenticate, requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE dispatch_alerts
     SET is_resolved = true, resolved_by = $1, resolved_at = NOW()
     WHERE id = $2 RETURNING *`,
    [req.user.id, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Alert not found' });
  res.json(rows[0]);
});

// ── SMS ───────────────────────────────────────────────────────

/** POST /api/sms/send — admin: trigger SMS template to trip passengers */
router.post('/sms/send', authenticate, requireAdmin, async (req, res) => {
  const { tripId, template, vars } = req.body;
  if (!tripId || !template) {
    return res.status(400).json({ error: 'tripId and template required' });
  }

  const results = await broadcastToTrip(tripId, template, vars || {});
  res.json({ sent: results.length, results });
});

/** POST /api/sms/broadcast — admin: emergency broadcast to manifest */
router.post('/sms/broadcast', authenticate, requireAdmin, async (req, res) => {
  const { manifestId, message } = req.body;
  if (!manifestId || !message) {
    return res.status(400).json({ error: 'manifestId and message required' });
  }

  const results = await emergencyBroadcast(manifestId, message);
  res.json({ sent: results.length, results });
});

module.exports = router;
