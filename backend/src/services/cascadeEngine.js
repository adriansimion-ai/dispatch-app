/**
 * Cascade Engine
 * When a flight delay arrives, atomically shift all linked trip pickup windows
 * and notify assigned drivers silently via WebSocket.
 */

const { pool } = require('../db');
const { notifyDriver, notifyAdminBroadcast } = require('./websocketEmitter');

/**
 * Cascade a flight delay to every Trip linked through GroupManifest → FlightFeed.
 *
 * @param {string} feedId        - UUID of the FlightFeed record
 * @param {object} payload       - Normalized flight status: { actualArrival, delayMinutes, status }
 * @param {object} offsets       - { Sedan: 15, PassengerVan: 45, LuggageVan: 45 }
 */
async function cascadeManifestShift(feedId, payload, offsets) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Find all manifests linked to this feed
    const { rows: manifests } = await client.query(
      `SELECT id, manifest_code FROM group_manifests WHERE flight_feed_id = $1`,
      [feedId]
    );

    if (!manifests.length) {
      await client.query('ROLLBACK');
      return;
    }

    const shiftedTrips = [];

    for (const manifest of manifests) {
      // Update manifest adjusted arrival
      await client.query(
        `UPDATE group_manifests
         SET adjusted_arrival = $1, status = CASE WHEN status = 'Confirmed' THEN 'Active' ELSE status END, updated_at = NOW()
         WHERE id = $2`,
        [payload.actualArrival || computeAdjustedArrival(payload), manifest.id]
      );

      // Fetch all trips for this manifest with vehicle type
      const { rows: trips } = await client.query(
        `SELECT t.id, t.trip_code, t.scheduled_pickup, t.driver_id,
                v.type AS vehicle_type
         FROM trips t
         JOIN vehicles v ON v.id = t.vehicle_id
         WHERE t.manifest_id = $1 AND t.status NOT IN ('Completed','Cancelled')`,
        [manifest.id]
      );

      for (const trip of trips) {
        const offset = offsets[trip.vehicle_type] ?? 45;
        const baseArrival = payload.actualArrival || computeAdjustedArrival(payload);
        const adjustedPickup = addMinutes(baseArrival, offset);

        await client.query(
          `UPDATE trips
           SET adjusted_pickup = $1, updated_at = NOW()
           WHERE id = $2`,
          [adjustedPickup, trip.id]
        );

        shiftedTrips.push({
          tripId: trip.id,
          tripCode: trip.trip_code,
          driverId: trip.driver_id,
          vehicleType: trip.vehicle_type,
          adjustedPickup,
          offset,
        });
      }
    }

    // Emit NOTIFY for WebSocket clients before commit
    await client.query(`SELECT pg_notify('trip_updated', $1)`, [
      JSON.stringify({ source: 'CASCADE', feedId, shiftedCount: shiftedTrips.length }),
    ]);

    await client.query('COMMIT');

    // After commit: push to individual drivers
    const SILENT_THRESHOLD_MIN = 30;

    for (const trip of shiftedTrips) {
      if (!trip.driverId) continue;

      const delta = payload.delayMinutes || 0;
      const showBanner = delta >= SILENT_THRESHOLD_MIN;

      notifyDriver(trip.driverId, 'PICKUP_SHIFT', {
        tripCode: trip.tripCode,
        adjustedPickup: trip.adjustedPickup,
        delayMinutes: delta,
        showBanner,
        message: showBanner
          ? `Flight delayed ${delta} min. New pickup: ${formatTime(trip.adjustedPickup)}`
          : null,
      });
    }

    notifyAdminBroadcast('CASCADE_COMPLETE', {
      feedId,
      manifestCount: manifests.length,
      tripCount: shiftedTrips.length,
      delayMinutes: payload.delayMinutes,
    });

    return shiftedTrips;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Force a manual cascade triggered by admin (POST /api/manifests/:id/cascade).
 */
async function forceManifestCascade(manifestId, pickupShiftMinutes) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: trips } = await client.query(
      `SELECT t.id, t.trip_code, t.scheduled_pickup, t.adjusted_pickup, t.driver_id,
              v.type AS vehicle_type
       FROM trips t
       JOIN vehicles v ON v.id = t.vehicle_id
       WHERE t.manifest_id = $1 AND t.status NOT IN ('Completed','Cancelled')`,
      [manifestId]
    );

    for (const trip of trips) {
      const base = trip.adjusted_pickup || trip.scheduled_pickup;
      const newPickup = addMinutes(base, pickupShiftMinutes);

      await client.query(
        `UPDATE trips SET adjusted_pickup = $1, updated_at = NOW() WHERE id = $2`,
        [newPickup, trip.id]
      );

      if (trip.driver_id) {
        notifyDriver(trip.driver_id, 'PICKUP_SHIFT', {
          tripCode: trip.trip_code,
          adjustedPickup: newPickup,
          delayMinutes: pickupShiftMinutes,
          showBanner: Math.abs(pickupShiftMinutes) >= 30,
        });
      }
    }

    await client.query('COMMIT');
    return trips.length;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ── HELPERS ─────────────────────────────────────────────────
function addMinutes(date, minutes) {
  if (!date) return null;
  const d = new Date(date);
  d.setMinutes(d.getMinutes() + minutes);
  return d;
}

function computeAdjustedArrival(payload) {
  if (payload.actualArrival) return payload.actualArrival;
  if (payload.scheduledArrival) return addMinutes(payload.scheduledArrival, payload.delayMinutes || 0);
  return new Date();
}

function formatTime(date) {
  if (!date) return '–';
  return new Date(date).toTimeString().slice(0, 5);
}

module.exports = { cascadeManifestShift, forceManifestCascade };
