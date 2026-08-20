/**
 * AdminDashboard — Fleet management & trip oversight.
 * - View active trips
 * - Manage vehicles
 * - Monitor driver status
 * - Real-time alerts
 */

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import GanttBoard from './GanttBoard';
import FleetWizard from './FleetWizard';
import './AdminDashboard.css';

export default function AdminDashboard() {
  const { t } = useTranslation();
  const [trips, setTrips] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showFleetWizard, setShowFleetWizard] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('schedule'); // 'schedule', 'vehicles', 'alerts'

  const token = localStorage.getItem('token');

  // ── FETCH DATA ────────────────────────────────────────────
  useEffect(() => {
    if (!token) return;
    
    setLoading(true);
    Promise.all([
      fetch('/api/trips', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch('/api/vehicles', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
    ])
      .then(([t, v]) => {
        setTrips(t || []);
        setVehicles(v || []);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  // ── ADD VEHICLE ───────────────────────────────────────────
  async function handleAddVehicle(vehicleData) {
    try {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(vehicleData),
      });
      const newVehicle = await res.json();
      setVehicles(prev => [...prev, newVehicle]);
      setShowFleetWizard(false);
    } catch (err) {
      console.error('Failed to add vehicle:', err);
    }
  }

  // ── BLOCK MOVE HANDLER ────────────────────────────────────
  function handleBlockMove(tripId, newPickupTime) {
    console.log(`Trip ${tripId} moved to ${newPickupTime}`);
    // TODO: Send update to backend
  }

  if (loading) {
    return <div className="admin-loading">{t('common.loading')}</div>;
  }

  return (
    <div className="admin-dashboard">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">GoGlobal Dispatch Admin</h1>
          <p className="admin-subtitle">Real-time fleet & trip management</p>
        </div>
        <div className="admin-header-actions">
          <input
            type="date"
            value={selectedDate.toISOString().split('T')[0]}
            onChange={e => setSelectedDate(new Date(e.target.value))}
            className="date-input"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="admin-tabs">
        <button
          className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`}
          onClick={() => setTab('schedule')}
        >
          📅 {t('ganttBoard.title')}
        </button>
        <button
          className={`tab-btn ${tab === 'vehicles' ? 'active' : ''}`}
          onClick={() => setTab('vehicles')}
        >
          🚗 Fleet ({vehicles.length})
        </button>
        <button
          className={`tab-btn ${tab === 'alerts' ? 'active' : ''}`}
          onClick={() => setTab('alerts')}
        >
          ⚠️ Alerts
        </button>
      </div>

      {error && <div className="admin-error">{error}</div>}

      {/* Tab Content */}
      <div className="admin-content">
        {tab === 'schedule' && (
          <div className="tab-pane">
            <GanttBoard
              trips={trips}
              vehicles={vehicles}
              selectedDate={selectedDate}
              onBlockMove={handleBlockMove}
            />
          </div>
        )}

        {tab === 'vehicles' && (
          <div className="tab-pane">
            <div className="vehicles-header">
              <h2>Fleet Management</h2>
              <button
                className="btn btn-primary"
                onClick={() => setShowFleetWizard(true)}
              >
                + Add Vehicle
              </button>
            </div>

            {vehicles.length === 0 ? (
              <div className="empty-state">
                <p>No vehicles in fleet</p>
                <button
                  className="btn btn-primary"
                  onClick={() => setShowFleetWizard(true)}
                >
                  Add First Vehicle
                </button>
              </div>
            ) : (
              <div className="vehicles-grid">
                {vehicles.map(v => (
                  <div key={v.id} className="vehicle-card">
                    <div className="vehicle-header">
                      <span className="vehicle-type">{v.type}</span>
                      <span className={`vehicle-status ${v.is_active ? 'active' : 'inactive'}`}>
                        {v.is_active ? '● Active' : '● Inactive'}
                      </span>
                    </div>
                    <div className="vehicle-info">
                      <div><strong>Fleet ID:</strong> {v.fleet_id}</div>
                      <div><strong>License:</strong> {v.license_plate}</div>
                      <div><strong>Seats:</strong> {v.seating_capacity} · <strong>Bags:</strong> {v.bag_piece_capacity}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <FleetWizard
              isOpen={showFleetWizard}
              onSubmit={handleAddVehicle}
              onCancel={() => setShowFleetWizard(false)}
            />
          </div>
        )}

        {tab === 'alerts' && (
          <div className="tab-pane">
            <h2>Recent Alerts</h2>
            <div className="empty-state">
              <p>No active alerts</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
