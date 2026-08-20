/**
 * DriverView — Isolated PWA interface for drivers.
 *
 * FIREWALL RULES ENFORCED AT UI LEVEL:
 * - No passenger phone, email, or contact info displayed
 * - No direct dial or SMS shortcuts present
 * - All alerts route to admin via structured payload only
 * - Map hand-off is coordinate-only (no passenger address in URL params)
 * - Trip completion is single-tap (no signature, photo, or receipt)
 */

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useSocket } from '../hooks/useSocket';

const FLIGHT_STATUS_COLOR = {
  'Landed':    { bg: '#0E2D4A', border: '#1A6BE8', text: '#1A6BE8', dot: '#1A6BE8' },
  'Delayed':   { bg: '#2D1E00', border: '#F0A500', text: '#F0A500', dot: '#F0A500' },
  'On Time':   { bg: '#0A2B1E', border: '#10B880', text: '#10B880', dot: '#10B880' },
  'Active':    { bg: '#1A0E2D', border: '#7C5CDB', text: '#7C5CDB', dot: '#7C5CDB' },
  'Scheduled': { bg: '#141C2B', border: '#2A3F60', text: '#6B8099', dot: '#3D5170' },
  'Cancelled': { bg: '#2D0E0E', border: '#E84040', text: '#E84040', dot: '#E84040' },
};

const ALERT_TYPES = [
  { key: 'NoShow',             label: 'No-Show — Passenger Not Present' },
  { key: 'VehicleIssue',       label: 'Vehicle Issue' },
  { key: 'TrafficDelay',       label: 'Traffic / Route Delay' },
  { key: 'PassengerCancelled', label: 'Passenger Cancelled' },
  { key: 'Other',              label: 'Other' },
];

export default function DriverView({ driverId, onExitToAdmin }) {
  const { t } = useTranslation();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showSign, setShowSign] = useState(false);
  const [showFlag, setShowFlag] = useState(false);
  const [flagType, setFlagType] = useState('NoShow');
  const [flagMessage, setFlagMessage] = useState('');
  const [flagSending, setFlagSending] = useState(false);
  const [delayBanner, setDelayBanner] = useState(null);
  const [completed, setCompleted] = useState(false);

  const socket = useSocket();

  // ── DATA FETCH ────────────────────────────────────────────
  useEffect(() => {
    if (!driverId) return;
    setLoading(true);
    fetch(`/api/drivers/${driverId}/trip`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    })
      .then(r => r.json())
      .then(data => { setTrip(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [driverId]);

  // ── REAL-TIME PICKUP SHIFTS ───────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onShift = (payload) => {
      if (!trip || payload.tripCode !== trip.trip_code) return;

      setTrip(prev => ({ ...prev, adjusted_pickup: payload.adjustedPickup }));

      if (payload.showBanner && payload.message) {
        setDelayBanner(payload.message);
        setTimeout(() => setDelayBanner(null), 15_000);
      }
    };

    socket.on('PICKUP_SHIFT', onShift);
    return () => socket.off('PICKUP_SHIFT', onShift);
  }, [socket, trip]);

  // ── ACTIONS ───────────────────────────────────────────────
  function openMaps() {
    if (!trip) return;
    const lat = trip.dest_lat;
    const lng = trip.dest_lng;
    // Hand off coordinates only — no passenger name in URL
    const url = `https://maps.google.com/?q=${lat},${lng}`;
    window.open(url, '_blank', 'noopener');
  }

  function openWaze() {
    if (!trip) return;
    const url = `https://waze.com/ul?ll=${trip.dest_lat},${trip.dest_lng}&navigate=yes`;
    window.open(url, '_blank', 'noopener');
  }

  async function completeTrip() {
    if (!trip) return;
    await fetch(`/api/trips/${trip.id}/status`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'Completed' }),
    });
    setCompleted(true);
  }

  async function submitFlag() {
    if (!flagMessage.trim()) return;
    setFlagSending(true);
    try {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tripId: trip.id,
          alertType: flagType,
          message: flagMessage,
          severity: flagType === 'NoShow' ? 'Critical' : 'High',
        }),
      });
      setShowFlag(false);
      setFlagMessage('');
    } finally {
      setFlagSending(false);
    }
  }

  // ── RENDER STATES ─────────────────────────────────────────
  if (loading) {
    return (
      <div className="driver-shell">
        <div className="driver-loading">{t('common.loading')}</div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="driver-shell">
        <div className="driver-completed">
          <div className="completed-icon">✓</div>
          <div className="completed-title">{t('driverView.completeTrip')}</div>
          <div className="completed-sub">No further action required</div>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="driver-shell">
        <div className="driver-no-trip">
          <div className="no-trip-icon">⏳</div>
          <div className="no-trip-title">{t('driverView.noActiveTrip')}</div>
          <div className="no-trip-sub">Dispatch will notify you when a trip is assigned</div>
        </div>
      </div>
    );
  }

  const effectivePickup = trip.adjusted_pickup || trip.scheduled_pickup;
  const isDelayed = !!trip.adjusted_pickup;
  const flightColors = FLIGHT_STATUS_COLOR[trip.flight_status] || FLIGHT_STATUS_COLOR['Scheduled'];

  return (
    <div className="driver-shell">

      {/* ── MEET & GREET SIGN OVERLAY ── */}
      {showSign && (
        <div className="sign-overlay" role="dialog" aria-label="Meet and greet sign">
          <div className="sign-logo">GoGlobal Transfer</div>
          <button className="sign-close-btn" onClick={() => setShowSign(false)}>
            ✕ Close Sign
          </button>
          <div className="sign-flight-label">
            {trip.flight_number} · {trip.airport} · {format(new Date(effectivePickup), 'HH:mm')}
          </div>
          <div className="sign-text">{trip.meet_greet_sign}</div>
          <div className="sign-rule" aria-hidden />
          <div className="sign-airport">ARRIVALS · {trip.flight_number} · BUCHAREST</div>
          <div className="sign-bags-footer">
            <span>🧳 {trip.bag_count} bags assigned</span>
            <span>{trip.fleet_id}</span>
          </div>
        </div>
      )}

      {/* ── FLAG MODAL ── */}
      {showFlag && (
        <div className="modal-overlay" role="dialog" aria-label="Flag issue to dispatch">
          <div className="modal-box">
            <div className="modal-header">
              <h3 className="modal-title flag-title">⚠ {t('driverView.reportIssue')}</h3>
              <button className="modal-close" onClick={() => setShowFlag(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label className="form-label" htmlFor="flagType">{t('driverView.selectReason')}</label>
                <select
                  id="flagType"
                  className="form-input"
                  value={flagType}
                  onChange={e => setFlagType(e.target.value)}
                >
                  <option value="NoShow">{t('driverView.noShowLabel')}</option>
                  <option value="VehicleIssue">{t('driverView.vehicleIssueLabel')}</option>
                  <option value="TrafficDelay">{t('driverView.trafficDelayLabel')}</option>
                  <option value="PassengerCancelled">{t('driverView.passengerCancelledLabel')}</option>
                  <option value="Other">{t('driverView.otherLabel')}</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="flagMsg">{t('driverView.description')}</label>
                <textarea
                  id="flagMsg"
                  className="form-input"
                  rows={4}
                  value={flagMessage}
                  onChange={e => setFlagMessage(e.target.value)}
                  placeholder="Describe the situation…"
                />
              </div>
              <div className="flag-firewall-notice">
                This alert routes directly to dispatch. Do not contact the passenger directly.
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost btn-sm" onClick={() => setShowFlag(false)}>{t('common.cancel')}</button>
              <button
                className="btn btn-danger btn-sm"
                onClick={submitFlag}
                disabled={flagSending || !flagMessage.trim()}
              >
                {flagSending ? 'Sending…' : t('driverView.sendAlert')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP BAR ── */}
      <div className="driver-topbar">
        {onExitToAdmin && (
          <button className="driver-back-btn" onClick={onExitToAdmin}>← Admin</button>
        )}
        <span className="driver-topbar-title">{t('driverView.title')}</span>
        <span className="driver-topbar-badge">DRIVER</span>
      </div>

      {/* ── DELAY BANNER ── */}
      {delayBanner && (
        <div className="delay-banner" role="alert">
          ⚡ {delayBanner}
        </div>
      )}

      {/* ── TRIP CONTENT ── */}
      <div className="driver-scroll">

        {/* Flight card */}
        <div className="driver-card">
          <div className="card-header">
            <div>
              <div className="card-flight-num">{trip.flight_number}</div>
              <div className="card-flight-route">{trip.flight_route || '–'}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div
                className="flight-status-pill"
                style={{ background: flightColors.bg, border: `1px solid ${flightColors.border}`, color: flightColors.text }}
              >
                <span
                  className="status-dot"
                  style={{ background: flightColors.dot }}
                />
                {trip.flight_status}
              </div>
              {isDelayed && (
                <div className="delay-note">
                  +{trip.delay_minutes} min delayed
                </div>
              )}
            </div>
          </div>

          {/* Pickup window */}
          <div className={`pickup-banner ${isDelayed ? 'is-delayed' : ''}`}>
            <div>
              <div className="pickup-time-label">PICKUP WINDOW</div>
              <div className="pickup-time-value">{format(new Date(effectivePickup), 'HH:mm')}</div>
              {isDelayed && (
                <div className="pickup-was">
                  {t('driverView.adjustedPickup')} {format(new Date(trip.scheduled_pickup), 'HH:mm')}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="pickup-time-label">VEHICLE</div>
              <div className="pickup-vehicle">{trip.fleet_id}</div>
              <div className="pickup-plate">{trip.license_plate}</div>
            </div>
          </div>

          <div className="card-body">
            {/* Pickup location */}
            <div className="detail-row">
              <div className="detail-icon">📍</div>
              <div>
                <div className="detail-label">{t('driverView.pickupTime')}</div>
                <div className="detail-value">{trip.origin}</div>
                {trip.terminal && (
                  <div className="detail-sub">Terminal {trip.terminal}{trip.gate ? ` · Gate ${trip.gate}` : ''}</div>
                )}
              </div>
            </div>

            {/* Destination */}
            <div className="detail-row">
              <div className="detail-icon">🏨</div>
              <div>
                <div className="detail-label">{t('driverView.destination')}</div>
                <div className="detail-value">{trip.destination}</div>
              </div>
            </div>

            {/* Bags and pax — no passenger names or contacts */}
            <div className="detail-row">
              <div className="detail-icon">🧳</div>
              <div style={{ flex: 1 }}>
                <div className="detail-label">BAGS ASSIGNED — THIS VEHICLE</div>
                <div className="bag-count">{trip.bag_count}</div>
                <div className="bag-label">pieces</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="detail-label">{t('driverView.passenger')}</div>
                <div className="pax-count">{trip.passenger_count}</div>
              </div>
            </div>

            {/* Sign text */}
            <div className="detail-row">
              <div className="detail-icon">📋</div>
              <div>
                <div className="detail-label">SIGN TEXT</div>
                <div className="sign-preview">{trip.meet_greet_sign}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Manifest note */}
        <div className="manifest-note">
          <span className="manifest-code">{trip.manifest_code}</span>
          <span className="manifest-firewall">
            Passenger contact via dispatch only — do not contact client directly
          </span>
        </div>

      </div>

      {/* ── ACTION BAR ── */}
      <div className="driver-actions">
        <div className="action-row-2">
          <button className="driver-btn btn-sign" onClick={() => setShowSign(true)}>
            <span aria-hidden>📋</span> {t('driverView.openMaps')}
          </button>
          <div style={{ display: 'flex', gap: 8, flex: 1 }}>
            <button className="driver-btn btn-maps" onClick={openMaps} style={{ flex: 1 }}>
              <span aria-hidden>🗺</span> Google Maps
            </button>
            <button className="driver-btn btn-waze" onClick={openWaze} style={{ flex: 1 }}>
              <span aria-hidden>🧭</span> Waze
            </button>
          </div>
        </div>
        <button className="driver-btn btn-complete" onClick={completeTrip}>
          ✓ {t('driverView.completeTrip')}
        </button>
        <button className="driver-btn btn-flag" onClick={() => setShowFlag(true)}>
          ⚠ {t('driverView.reportIssue')}
        </button>
      </div>

    </div>
  );
}
