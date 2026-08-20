/**
 * Flight Feed & Delay Engine Routes
 */

const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/firewall');
const { watchFlight, injectMockDelay } = require('../services/flightProcessor');
const { handleDeliveryWebhook } = require('../services/smsGateway');

/** POST /api/flights/watch — register a flight number for polling */
router.post('/watch', authenticate, requireAdmin, async (req, res) => {
  const { flightNumber } = req.body;
  if (!flightNumber) return res.status(400).json({ error: 'flightNumber required' });

  await watchFlight(flightNumber);
  res.json({ watching: flightNumber });
});

/** GET /api/flights/:flightNumber — current snapshot */
router.get('/:flightNumber', authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM flight_feeds WHERE flight_number = $1 ORDER BY last_polled_at DESC LIMIT 1`,
    [req.params.flightNumber]
  );
  if (!rows.length) return res.status(404).json({ error: 'Flight not found in feed' });
  res.json(rows[0]);
});

/** POST /api/flights/simulate-delay — dev: inject a delay payload */
router.post('/simulate-delay', authenticate, requireAdmin, async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Simulation disabled in production' });
  }

  const { flightNumber, delayMinutes, status } = req.body;
  if (!flightNumber || typeof delayMinutes !== 'number') {
    return res.status(400).json({ error: 'flightNumber and delayMinutes required' });
  }

  await injectMockDelay(flightNumber, delayMinutes, status || 'Delayed');
  res.json({ injected: true, flightNumber, delayMinutes });
});

/** GET /api/flights/offsets — current pickup offset config */
router.get('/offsets', authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT vehicle_type, offset_minutes, updated_at FROM pickup_offsets ORDER BY vehicle_type`
  );
  res.json(rows);
});

/** PUT /api/flights/offsets — admin: update a vehicle type offset */
router.put('/offsets', authenticate, requireAdmin, async (req, res) => {
  const { vehicleType, offsetMinutes } = req.body;
  const validTypes = ['Sedan', 'PassengerVan', 'LuggageVan'];
  if (!validTypes.includes(vehicleType)) {
    return res.status(400).json({ error: `vehicleType must be one of: ${validTypes.join(', ')}` });
  }

  const { rows } = await pool.query(
    `INSERT INTO pickup_offsets (vehicle_type, offset_minutes)
     VALUES ($1, $2)
     ON CONFLICT (vehicle_type) DO UPDATE SET offset_minutes = EXCLUDED.offset_minutes, updated_at = NOW()
     RETURNING *`,
    [vehicleType, offsetMinutes]
  );
  res.json(rows[0]);
});

/** POST /webhooks/twilio/delivery — Twilio delivery status callback */
router.post('/twilio/delivery', async (req, res) => {
  // Twilio signs webhooks — validate signature in production
  await handleDeliveryWebhook(req.body);
  res.sendStatus(204);
});

module.exports = router;
