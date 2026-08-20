/**
 * SMS Gateway Service (Twilio)
 * Admin-only trigger path. Passengers never receive driver identity.
 * Sender number is always masked (Twilio from number).
 */

const twilio = require('twilio');
const { pool } = require('../db');

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const FROM_NUMBER = process.env.TWILIO_FROM_NUMBER; // masked sender

// ── TEMPLATE RENDERER ────────────────────────────────────────
const templates = {
  LandingAlert: (vars) =>
    `Your flight ${vars.flightNumber} has landed at ${vars.airport}.\n\n` +
    `Your driver is waiting with a sign reading:\n「${vars.meetGreetSign}」\n\n` +
    `Location: ${vars.terminalInfo}\n` +
    `Luggage notes: ${vars.bagCount} bag(s) assigned.\n\n` +
    `Your driver will be present until ${vars.waitUntil}.\n` +
    `For assistance: ${vars.adminContact}`,

  DelayUpdate: (vars) =>
    `UPDATE: Flight ${vars.flightNumber} is now delayed.\n\n` +
    `New estimated arrival: ${vars.newArrivalTime}\n` +
    `Revised pickup window: ${vars.revisedPickup}\n\n` +
    `Your driver and vehicle assignment is unchanged.\n` +
    `No action required.\n\n` +
    `Questions: ${vars.adminContact}`,

  EmergencyBroadcast: (vars) =>
    `URGENT — GoGlobal Transfer Operations:\n\n` +
    `${vars.broadcastMessage}\n\n` +
    `Your booking ref: ${vars.bookingRef}\n` +
    `Contact operations immediately: ${vars.adminContact}\n\n` +
    `Ref: ${vars.manifestCode}`,

  DriverInfo: (vars) =>
    `Your GoGlobal Transfer is confirmed.\n\n` +
    `Flight: ${vars.flightNumber} arriving ${vars.scheduledArrival}\n` +
    `Sign text: 「${vars.meetGreetSign}」\n` +
    `Vehicle: ${vars.vehicleType}\n\n` +
    `Your driver will be at the arrivals exit.\n` +
    `No need to call — they will find you by sign.\n\n` +
    `Operations: ${vars.adminContact}\n` +
    `Ref: ${vars.tripCode}`,
};

/**
 * Send a single templated SMS to one recipient.
 * Always logs to sms_log regardless of delivery outcome.
 *
 * @param {object} opts
 * @param {string} opts.to          - Recipient phone (E.164)
 * @param {string} opts.template    - Template name key
 * @param {object} opts.vars        - Template variables
 * @param {string} [opts.tripId]    - Optional trip UUID for audit log
 */
async function sendSMS({ to, template, vars, tripId = null }) {
  const renderer = templates[template];
  if (!renderer) throw new Error(`Unknown SMS template: ${template}`);

  const body = renderer({ adminContact: process.env.ADMIN_CONTACT_NUMBER, ...vars });

  let twilioSid = null;
  let status = 'Queued';

  const logRow = await pool.query(
    `INSERT INTO sms_logs (trip_id, recipient_phone_hash, template, body, status)
     VALUES ($1, digest($2, 'sha256'), $3, $4, 'Queued')
     RETURNING id`,
    [tripId, to, template, body]
  );
  const logId = logRow.rows[0].id;

  try {
    const message = await client.messages.create({ body, from: FROM_NUMBER, to });
    twilioSid = message.sid;
    status = 'Sent';
  } catch (err) {
    status = 'Failed';
    console.error(`[SMSGateway] send failed for log ${logId}:`, err.message);
  } finally {
    await pool.query(
      `UPDATE sms_logs SET status = $1, twilio_sid = $2, sent_at = NOW() WHERE id = $3`,
      [status, twilioSid, logId]
    );
  }

  return { logId, twilioSid, status };
}

/**
 * Send the same template to all smsOptIn passengers on a trip.
 */
async function broadcastToTrip(tripId, template, extraVars = {}) {
  const { rows: passengers } = await pool.query(
    `SELECT p.phone, t.trip_code, t.meet_greet_sign, t.bag_count,
            f.flight_number, f.actual_arrival, f.scheduled_arrival,
            f.terminal, v.type AS vehicle_type
     FROM passenger_refs p
     JOIN trips t ON t.id = p.trip_id
     JOIN group_manifests m ON m.id = t.manifest_id
     JOIN flight_feeds f ON f.id = m.flight_feed_id
     JOIN vehicles v ON v.id = t.vehicle_id
     WHERE p.trip_id = $1 AND p.sms_opt_in = true`,
    [tripId]
  );

  const results = [];
  for (const pax of passengers) {
    const arrival = pax.actual_arrival || pax.scheduled_arrival;
    const arrivalStr = arrival
      ? new Date(arrival).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
      : '–';

    const vars = {
      flightNumber: pax.flight_number,
      meetGreetSign: pax.meet_greet_sign,
      bagCount: pax.bag_count,
      tripCode: pax.trip_code,
      vehicleType: pax.vehicle_type,
      scheduledArrival: arrivalStr,
      newArrivalTime: arrivalStr,
      airport: 'OTP Bucharest',
      terminalInfo: `Terminal ${pax.terminal || '1'}`,
      waitUntil: '–',
      ...extraVars,
    };

    const result = await sendSMS({ to: pax.phone, template, vars, tripId });
    results.push(result);
  }

  return results;
}

/**
 * Emergency broadcast to all sms_opt_in passengers on a manifest.
 */
async function emergencyBroadcast(manifestId, broadcastMessage) {
  const { rows } = await pool.query(
    `SELECT p.phone, t.trip_code, m.manifest_code, t.id AS trip_id
     FROM passenger_refs p
     JOIN trips t ON t.id = p.trip_id
     WHERE t.manifest_id = $1 AND p.sms_opt_in = true`,
    [manifestId]
  );

  const results = [];
  for (const row of rows) {
    const result = await sendSMS({
      to: row.phone,
      template: 'EmergencyBroadcast',
      vars: {
        broadcastMessage,
        bookingRef: row.trip_code,
        manifestCode: row.manifest_code,
      },
      tripId: row.trip_id,
    });
    results.push(result);
  }

  return results;
}

/**
 * Twilio delivery status webhook handler.
 * Called by POST /webhooks/twilio/delivery
 */
async function handleDeliveryWebhook(body) {
  const { SmsSid, MessageStatus } = body;
  if (!SmsSid) return;

  const statusMap = {
    sent: 'Sent',
    delivered: 'Delivered',
    failed: 'Failed',
    undelivered: 'Failed',
  };

  await pool.query(
    `UPDATE sms_logs SET status = $1 WHERE twilio_sid = $2`,
    [statusMap[MessageStatus] || MessageStatus, SmsSid]
  );
}

module.exports = { sendSMS, broadcastToTrip, emergencyBroadcast, handleDeliveryWebhook };
