/**
 * GoGlobal Dispatch — Express Server
 * Entry point: HTTP + WebSocket + scheduled flight poller
 */

require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');

const { pool } = require('./db');
const wsEmitter = require('./services/websocketEmitter');
const manifestRoutes = require('./routes/manifests');
const vehicleRoutes = require('./routes/vehicles');
const flightRoutes = require('./routes/flights');
const alertRoutes = require('./routes/alerts');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL, credentials: true }
});

// ── MIDDLEWARE ────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // for Twilio webhook body

// ── ROUTES ────────────────────────────────────────────────────
app.use('/api/manifests', manifestRoutes);
app.use('/api', manifestRoutes);           // /api/trips/* also on manifest router
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/flights', flightRoutes);
app.use('/api', alertRoutes);             // /api/alerts, /api/sms/*
app.use('/webhooks', flightRoutes);       // /webhooks/twilio/delivery

// ── HEALTH ────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'connected', ts: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, db: 'disconnected' });
  }
});

// ── WEBSOCKET AUTH & ROOMS ────────────────────────────────────
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Auth token required'));

  try {
    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const { user } = socket;

  if (user.role === 'admin') {
    socket.join('admin-broadcast');
  } else if (user.role === 'driver' && user.driverId) {
    socket.join(`driver-${user.driverId}`);
  }

  socket.on('disconnect', () => {
    // rooms are auto-cleaned by socket.io
  });
});

// ── POSTGRES LISTEN/NOTIFY → WEBSOCKET BRIDGE ────────────────
async function setupPgNotify() {
  const client = await pool.connect();

  await client.query('LISTEN trip_updated');

  client.on('notification', (msg) => {
    try {
      const payload = JSON.parse(msg.payload);
      io.to('admin-broadcast').emit('DB_TRIP_UPDATED', payload);
    } catch {
      // malformed payload — ignore
    }
  });

  // Keep client alive
  setInterval(() => client.query('SELECT 1'), 30_000);
}

// ── ERROR HANDLER ─────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

// ── START ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

wsEmitter.init(io);

server.listen(PORT, async () => {
  console.log(`[Dispatch] Server running on :${PORT}`);
  await setupPgNotify();
});
