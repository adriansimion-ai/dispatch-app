/**
 * GanttBoard — Split-grid schedule board, grouped by vehicle tier.
 * FIDS (airport departure board) aesthetic: dark lanes, amber time axis.
 * Time blocks are draggable (calls onBlockMove for admin re-scheduling).
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { format, addMinutes, startOfDay, differenceInMinutes } from 'date-fns';

const TIER_CONFIG = [
  { key: 'Sedan',        label: 'SEDANS',         color: '#F0A500' },
  { key: 'PassengerVan', label: 'PASSENGER VANS',  color: '#1A6BE8' },
  { key: 'LuggageVan',  label: 'LUGGAGE VANS',    color: '#10B880' },
];

const FLIGHT_STATUS_CLASS = {
  'Landed':    'status-landed',
  'Delayed':   'status-delayed',
  'On Time':   'status-on-time',
  'Active':    'status-active',
  'Scheduled': 'status-scheduled',
  'Cancelled': 'status-cancelled',
};

// Gantt viewport: 07:00–23:00 local time = 960 minutes
const DAY_START_H = 7;
const DAY_END_H   = 23;
const TOTAL_MIN   = (DAY_END_H - DAY_START_H) * 60;

function minutesPct(date, referenceDate) {
  const dayStart = startOfDay(referenceDate);
  dayStart.setHours(DAY_START_H);
  const delta = differenceInMinutes(date, dayStart);
  return Math.max(0, Math.min(100, (delta / TOTAL_MIN) * 100));
}

function durationPct(minutes) {
  return (minutes / TOTAL_MIN) * 100;
}

export default function GanttBoard({
  trips = [],
  vehicles = [],
  selectedDate = new Date(),
  onBlockClick,
  onBlockMove,
}) {
  const trackRefs = useRef({});
  const dragState = useRef(null);
  const [nowPct, setNowPct] = useState(() => minutesPct(new Date(), selectedDate));

  // Update "now" line every minute
  useEffect(() => {
    const id = setInterval(() => setNowPct(minutesPct(new Date(), selectedDate)), 60_000);
    return () => clearInterval(id);
  }, [selectedDate]);

  // ── DRAG HANDLERS ─────────────────────────────────────────
  const onDragStart = useCallback((e, trip) => {
    dragState.current = { tripId: trip.id, startX: e.clientX, origPickup: trip.adjustedPickup || trip.scheduledPickup };
    e.currentTarget.style.opacity = '0.6';
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const onDrop = useCallback((e, vehicleId) => {
    e.preventDefault();
    if (!dragState.current) return;

    const trackEl = trackRefs.current[vehicleId];
    if (!trackEl) return;

    const rect = trackEl.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    const deltaMin = Math.round(pct * TOTAL_MIN);
    const dayStart = startOfDay(selectedDate);
    dayStart.setHours(DAY_START_H);
    const newPickup = addMinutes(dayStart, deltaMin);

    onBlockMove?.(dragState.current.tripId, newPickup);
    dragState.current = null;
  }, [selectedDate, onBlockMove]);

  const onDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };

  // ── TIME AXIS ─────────────────────────────────────────────
  const hours = [];
  for (let h = DAY_START_H; h <= DAY_END_H; h++) hours.push(h);

  return (
    <div className="gantt-root">
      {/* Time axis header */}
      <div className="gantt-axis-row">
        <div className="gantt-label-col gantt-axis-label">Vehicle</div>
        <div className="gantt-track-area gantt-axis-hours">
          {hours.map(h => (
            <div key={h} className="gantt-hour-tick">
              {String(h).padStart(2, '0')}:00
            </div>
          ))}
        </div>
      </div>

      {/* Tiers + rows */}
      {TIER_CONFIG.map(tier => {
        const tierVehicles = vehicles.filter(v => v.type === tier.key && v.is_active);

        return (
          <div key={tier.key} className="gantt-tier-group">
            {/* Tier header */}
            <div className="gantt-tier-header">
              <div className="gantt-label-col">
                <span className="tier-label" style={{ color: tier.color }}>{tier.label}</span>
                <span className="tier-count">{tierVehicles.length} units</span>
              </div>
              <div className="gantt-track-area tier-header-bg" />
            </div>

            {/* Vehicle rows */}
            {tierVehicles.map(vehicle => {
              const vehicleTrips = trips.filter(t => t.vehicle_id === vehicle.id);

              return (
                <div key={vehicle.id} className="gantt-row">
                  <div className="gantt-label-col gantt-row-label">
                    <span className="label-fleet-id">{vehicle.fleet_id}</span>
                    <span className="label-plate">{vehicle.license_plate}</span>
                    {vehicle.driver_name && (
                      <span className="label-driver">{vehicle.driver_name.split(' ')[0]}</span>
                    )}
                  </div>

                  <div
                    className="gantt-track-area gantt-row-track"
                    ref={el => { trackRefs.current[vehicle.id] = el; }}
                    onDragOver={onDragOver}
                    onDrop={e => onDrop(e, vehicle.id)}
                  >
                    {/* Grid lines */}
                    <div className="track-grid" aria-hidden />

                    {/* Now line */}
                    {nowPct > 0 && nowPct < 100 && (
                      <div className="now-line" style={{ left: `${nowPct}%` }} aria-label="Current time" />
                    )}

                    {/* Trip blocks */}
                    {vehicleTrips.map(trip => {
                      const pickup = trip.adjusted_pickup || trip.scheduled_pickup;
                      const left = minutesPct(new Date(pickup), selectedDate);
                      const width = durationPct(trip.duration_minutes || 60);
                      const isDelayed = trip.flight_status === 'Delayed';
                      const isCompleted = trip.status === 'Completed';
                      const typeClass = {
                        Sedan: 'block-sedan',
                        PassengerVan: 'block-van',
                        LuggageVan: 'block-luggage',
                      }[vehicle.type] || 'block-van';

                      return (
                        <div
                          key={trip.id}
                          className={`trip-block ${typeClass} ${isDelayed ? 'is-delayed' : ''} ${isCompleted ? 'is-completed' : ''}`}
                          style={{ left: `${left}%`, width: `${Math.max(width, 3)}%` }}
                          draggable={!isCompleted}
                          onDragStart={e => onDragStart(e, trip)}
                          onDragEnd={e => { e.currentTarget.style.opacity = ''; }}
                          onClick={() => onBlockClick?.(trip)}
                          role="button"
                          tabIndex={0}
                          aria-label={`${trip.flight_number} – ${trip.destination} – ${format(new Date(pickup), 'HH:mm')}`}
                        >
                          <span className="block-flight">{trip.flight_number}</span>
                          <span className="block-dest">
                            {(trip.destination || '').split(' ').slice(0, 2).join(' ')}
                          </span>
                          {isDelayed && <span className="block-delay-dot" aria-label="Delayed" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
