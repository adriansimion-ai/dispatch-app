-- GoGlobal Dispatch — PostgreSQL Schema
-- Run once against a fresh database.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── SEQUENCES ────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS manifest_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS trip_code_seq START 1;

-- ── FLIGHT FEEDS ─────────────────────────────────────────────
CREATE TABLE flight_feeds (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  flight_number    VARCHAR(10) NOT NULL,
  origin_iata      CHAR(3),
  destination_iata CHAR(3),
  scheduled_departure TIMESTAMPTZ,
  scheduled_arrival   TIMESTAMPTZ NOT NULL,
  actual_arrival      TIMESTAMPTZ,
  status           VARCHAR(20) NOT NULL DEFAULT 'Scheduled',
  -- CHECK (status IN ('Scheduled','Active','Landed','Delayed','Cancelled','Diverted')),
  delay_minutes    INTEGER NOT NULL DEFAULT 0,
  terminal         VARCHAR(5),
  gate             VARCHAR(10),
  data_source      VARCHAR(50) DEFAULT 'FlightAware',
  last_polled_at   TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (flight_number, DATE(scheduled_arrival AT TIME ZONE 'Europe/Bucharest'))
);

-- ── VEHICLES ─────────────────────────────────────────────────
CREATE TABLE vehicles (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fleet_id           VARCHAR(20) NOT NULL UNIQUE,
  type               VARCHAR(20) NOT NULL,
  -- CHECK (type IN ('Sedan','PassengerVan','LuggageVan')),
  license_plate      VARCHAR(12) NOT NULL UNIQUE,
  seating_capacity   SMALLINT,
  bag_piece_capacity SMALLINT,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  current_driver_id  UUID,  -- FK added after drivers table
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ
);

-- ── DRIVERS ──────────────────────────────────────────────────
CREATE TABLE drivers (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name       VARCHAR(100) NOT NULL,
  phone_number    VARCHAR(20) NOT NULL,   -- NEVER returned in driver-scoped API
  email           VARCHAR(150),
  license_number  VARCHAR(30),
  is_available    BOOLEAN NOT NULL DEFAULT TRUE,
  current_trip_id UUID,                  -- FK added after trips
  device_token    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE vehicles
  ADD CONSTRAINT fk_vehicle_driver
  FOREIGN KEY (current_driver_id) REFERENCES drivers(id) ON DELETE SET NULL;

-- ── GROUP MANIFESTS ───────────────────────────────────────────
CREATE TABLE group_manifests (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  manifest_code    VARCHAR(20) NOT NULL UNIQUE,
  flight_feed_id   UUID NOT NULL REFERENCES flight_feeds(id),
  arrival_airport  CHAR(3) NOT NULL,  -- OTP or BBU
  scheduled_arrival TIMESTAMPTZ NOT NULL,
  adjusted_arrival  TIMESTAMPTZ,
  total_passengers INTEGER NOT NULL DEFAULT 0,
  total_bag_count  INTEGER NOT NULL DEFAULT 0,
  status           VARCHAR(20) NOT NULL DEFAULT 'Draft',
  -- CHECK (status IN ('Draft','Confirmed','Active','Completed','Cancelled')),
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ
);

CREATE INDEX idx_manifests_flight ON group_manifests (flight_feed_id);
CREATE INDEX idx_manifests_arrival ON group_manifests (scheduled_arrival);

-- ── TRIPS ────────────────────────────────────────────────────
CREATE TABLE trips (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_code         VARCHAR(20) NOT NULL UNIQUE,
  manifest_id       UUID NOT NULL REFERENCES group_manifests(id) ON DELETE RESTRICT,
  vehicle_id        UUID NOT NULL REFERENCES vehicles(id),
  driver_id         UUID REFERENCES drivers(id) ON DELETE SET NULL,
  origin            TEXT NOT NULL,
  destination       TEXT NOT NULL,
  destination_coords POINT,            -- (lat, lng) for map hand-off
  scheduled_pickup  TIMESTAMPTZ NOT NULL,
  adjusted_pickup   TIMESTAMPTZ,       -- set by cascade engine on delay
  duration_minutes  SMALLINT DEFAULT 60,
  passenger_count   INTEGER NOT NULL DEFAULT 0,
  bag_count         INTEGER NOT NULL DEFAULT 0,
  meet_greet_sign   VARCHAR(120) NOT NULL,
  status            VARCHAR(20) NOT NULL DEFAULT 'Assigned',
  -- CHECK (status IN ('Assigned','EnRoute','OnSite','Completed','Cancelled','NoShow')),
  notes             TEXT,
  flag_reason       TEXT,
  flagged_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ
);

CREATE INDEX idx_trips_manifest ON trips (manifest_id);
CREATE INDEX idx_trips_vehicle ON trips (vehicle_id);
CREATE INDEX idx_trips_driver ON trips (driver_id);
CREATE INDEX idx_trips_pickup ON trips (scheduled_pickup);

ALTER TABLE drivers
  ADD CONSTRAINT fk_driver_trip
  FOREIGN KEY (current_trip_id) REFERENCES trips(id) ON DELETE SET NULL;

-- ── PASSENGER REFS ────────────────────────────────────────────
-- Admin-only. Never exposed through driver API endpoints.
CREATE TABLE passenger_refs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id     UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  full_name   VARCHAR(100) NOT NULL,
  phone       VARCHAR(20) NOT NULL,   -- stored plain; hash used in SMS logs
  email       VARCHAR(150),
  is_vip      BOOLEAN NOT NULL DEFAULT FALSE,
  sms_opt_in  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pax_trip ON passenger_refs (trip_id);

-- ── DISPATCH ALERTS ───────────────────────────────────────────
CREATE TABLE dispatch_alerts (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id      UUID NOT NULL REFERENCES trips(id),
  driver_id    UUID NOT NULL REFERENCES drivers(id),
  alert_type   VARCHAR(30) NOT NULL,
  -- CHECK (alert_type IN ('NoShow','VehicleIssue','TrafficDelay','PassengerCancelled','Other')),
  message      TEXT NOT NULL,
  severity     VARCHAR(10) NOT NULL DEFAULT 'High',
  -- CHECK (severity IN ('Low','Medium','High','Critical')),
  is_resolved  BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_by  UUID REFERENCES drivers(id),  -- admin user id
  resolved_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_open ON dispatch_alerts (is_resolved, created_at DESC);

-- ── SMS LOGS ─────────────────────────────────────────────────
CREATE TABLE sms_logs (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id              UUID REFERENCES trips(id) ON DELETE SET NULL,
  recipient_phone_hash BYTEA NOT NULL,  -- sha256(phone)
  template             VARCHAR(30) NOT NULL,
  body                 TEXT NOT NULL,
  status               VARCHAR(15) NOT NULL DEFAULT 'Queued',
  -- CHECK (status IN ('Queued','Sent','Delivered','Failed')),
  twilio_sid           VARCHAR(50),
  sent_at              TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── PICKUP OFFSETS (admin-editable) ──────────────────────────
CREATE TABLE pickup_offsets (
  vehicle_type    VARCHAR(20) PRIMARY KEY,
  offset_minutes  SMALLINT NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO pickup_offsets (vehicle_type, offset_minutes) VALUES
  ('Sedan',        15),
  ('PassengerVan', 45),
  ('LuggageVan',   45)
ON CONFLICT DO NOTHING;

-- ── TRIGGER: auto-update updated_at ──────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_manifests_updated_at
  BEFORE UPDATE ON group_manifests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_trips_updated_at
  BEFORE UPDATE ON trips
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
