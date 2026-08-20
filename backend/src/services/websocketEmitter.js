/**
 * WebSocket Emitter
 * Centralizes all real-time push to admin dashboard and driver PWA sessions.
 * Initialized once in server.js, then used across services.
 */

let io = null;

function init(socketIO) {
  io = socketIO;
}

/**
 * Push an event to all connected admin dashboard sessions.
 * @param {string} event
 * @param {object} payload
 */
function notifyAdminBroadcast(event, payload) {
  if (!io) return;
  io.to('admin-broadcast').emit(event, payload);
}

/**
 * Push a silent update to a specific driver's session.
 * Driver joins room 'driver-{driverId}' on connect.
 *
 * @param {string} driverId
 * @param {string} event
 * @param {object} payload
 */
function notifyDriver(driverId, event, payload) {
  if (!io) return;
  io.to(`driver-${driverId}`).emit(event, payload);
}

module.exports = { init, notifyAdminBroadcast, notifyDriver };
