/**
 * Communication Firewall Middleware
 *
 * Enforces the strict admin-only communication policy at the API level.
 * - Driver-scoped tokens receive stripped responses (no passenger contacts)
 * - All alert submissions from drivers route to admin queue only
 * - No passenger phone/email ever appears in driver API responses
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;

/**
 * Authenticate request and attach decoded payload to req.user.
 * Roles: 'admin' | 'driver'
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing auth token' });
  }

  try {
    const token = header.slice(7);
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Restrict endpoint to admin role only.
 */
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

/**
 * Restrict endpoint to driver role only.
 */
function requireDriver(req, res, next) {
  if (req.user?.role !== 'driver') {
    return res.status(403).json({ error: 'Driver access required' });
  }
  next();
}

/**
 * Strip all passenger PII from any response object or array.
 * Applied automatically to all driver-scoped responses.
 *
 * Removed fields: passenger_refs, phone, email, passenger_phone,
 *                 passenger_email, contact, contacts
 */
const STRIPPED_FIELDS = new Set([
  'phone', 'email', 'passenger_phone', 'passenger_email',
  'contact', 'contacts', 'passenger_refs', 'passengers',
  'client_phone', 'client_email',
]);

function stripPassengerPII(obj) {
  if (Array.isArray(obj)) return obj.map(stripPassengerPII);
  if (obj === null || typeof obj !== 'object') return obj;

  const out = {};
  for (const [key, val] of Object.entries(obj)) {
    if (STRIPPED_FIELDS.has(key)) continue;
    out[key] = stripPassengerPII(val);
  }
  return out;
}

/**
 * Middleware: if the requester is a driver, sanitize the response body
 * before it leaves the server. Wraps res.json().
 */
function applyFirewall(req, res, next) {
  if (req.user?.role === 'driver') {
    const originalJson = res.json.bind(res);
    res.json = (body) => originalJson(stripPassengerPII(body));
  }
  next();
}

/**
 * Scope guard: drivers can only access their own trip.
 * Usage: router.get('/trips/:id', authenticate, ownTripOnly, handler)
 */
function ownTripOnly(req, res, next) {
  if (req.user?.role === 'admin') return next();

  const { driverId } = req.user;
  if (!driverId) return res.status(403).json({ error: 'Driver identity required' });

  // The handler must check trip.driverId === req.user.driverId
  req.scopedDriverId = driverId;
  next();
}

/**
 * Block any driver attempt to directly contact a passenger
 * (belt-and-suspenders guard for any future endpoint that might expose contacts).
 */
function blockDirectPassengerContact(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      error: 'Direct passenger contact is disabled. Route all communications through admin dispatch.',
      code: 'FIREWALL_BLOCK',
    });
  }
  next();
}

module.exports = {
  authenticate,
  requireAdmin,
  requireDriver,
  applyFirewall,
  ownTripOnly,
  blockDirectPassengerContact,
  stripPassengerPII,
};
