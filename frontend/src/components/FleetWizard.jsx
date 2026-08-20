/**
 * FleetWizard — Manual vehicle provisioning (no import required).
 * Three-step modal: Type selection → Specs → Confirm.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export default function FleetWizard({ onSubmit, onCancel, isOpen }) {
  const { t } = useTranslation();
  
  const VEHICLE_TYPES = [
    {
      key: 'Sedan',
      labelKey: 'fleetWizard.sedanLabel',
      subLabelKey: 'fleetWizard.sedanSubLabel',
      icon: '🚗',
      defaultSeats: 4,
      defaultBags: 6,
    },
    {
      key: 'PassengerVan',
      labelKey: 'fleetWizard.vanLabel',
      subLabelKey: 'fleetWizard.vanSubLabel',
      icon: '🚐',
      defaultSeats: 8,
      defaultBags: 16,
    },
    {
      key: 'LuggageVan',
      labelKey: 'fleetWizard.luggageVanLabel',
      subLabelKey: 'fleetWizard.luggageVanSubLabel',
      icon: '🚚',
      defaultSeats: 2,
      defaultBags: 30,
    },
  ];

  const STEPS = ['fleetWizard.step1', 'fleetWizard.step2', 'fleetWizard.step3'];
  
  const empty = () => ({
    type: null,
    fleetId: '',
    licensePlate: '',
    seatingCapacity: '',
    bagPieceCapacity: '',
  });

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(empty());
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const selectedType = VEHICLE_TYPES.find(t => t.key === form.type);

  function set(field, value) {
    setForm(f => ({ ...f, [field]: value }));
    setErrors(e => ({ ...e, [field]: undefined }));
  }

  function selectType(typeKey) {
    const t = VEHICLE_TYPES.find(x => x.key === typeKey);
    setForm(f => ({
      ...f,
      type: typeKey,
      seatingCapacity: String(t.defaultSeats),
      bagPieceCapacity: String(t.defaultBags),
    }));
  }

  function validate() {
    const errs = {};
    if (step === 0 && !form.type) errs.type = t('fleetWizard.selectVehicleType');
    if (step === 1) {
      if (!form.fleetId.trim()) errs.fleetId = t('fleetWizard.required');
      if (!form.licensePlate.trim()) errs.licensePlate = t('fleetWizard.required');
      if (!form.seatingCapacity || isNaN(Number(form.seatingCapacity))) errs.seatingCapacity = t('fleetWizard.mustBeNumber');
      if (!form.bagPieceCapacity || isNaN(Number(form.bagPieceCapacity))) errs.bagPieceCapacity = t('fleetWizard.mustBeNumber');
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function advance() {
    if (!validate()) return;
    if (step < STEPS.length - 1) setStep(s => s + 1);
  }

  function back() {
    setStep(s => Math.max(0, s - 1));
  }

  async function submit() {
    setSubmitting(true);
    try {
      await onSubmit({
        type: form.type,
        fleetId: form.fleetId.toUpperCase(),
        licensePlate: form.licensePlate.toUpperCase(),
        seatingCapacity: Number(form.seatingCapacity),
        bagPieceCapacity: Number(form.bagPieceCapacity),
      });
      setForm(empty());
      setStep(0);
    } finally {
      setSubmitting(false);
    }
  }

  function cancel() {
    setForm(empty());
    setStep(0);
    setErrors({});
    onCancel();
  }

  return (
    <div className="wizard-overlay" role="dialog" aria-modal aria-label="Add Fleet Asset">
      <div className="wizard-box">

        {/* Header */}
        <div className="wizard-header">
          <h2 className="wizard-title">{t('fleetWizard.title')}</h2>
          <button className="wizard-close" onClick={cancel} aria-label="Close">✕</button>
        </div>

        {/* Step indicator */}
        <div className="wizard-steps" aria-label="Progress">
          {STEPS.map((labelKey, i) => (
            <div
              key={labelKey}
              className={`wizard-step ${i === step ? 'active' : i < step ? 'done' : ''}`}
            >
              <div className="step-circle">
                {i < step ? '✓' : i + 1}
              </div>
              <span className="step-label">{t(labelKey)}</span>
              {i < STEPS.length - 1 && <span className="step-sep" aria-hidden>›</span>}
            </div>
          ))}
        </div>

        {/* Step 0: Type selection */}
        {step === 0 && (
          <div className="wizard-body">
            <p className="wizard-instruction">{t('fleetWizard.selectType')}</p>
            {errors.type && <div className="form-error">{errors.type}</div>}
            <div className="type-grid">
              {VEHICLE_TYPES.map(vt => (
                <button
                  key={vt.key}
                  className={`type-card ${form.type === vt.key ? 'selected' : ''}`}
                  onClick={() => selectType(vt.key)}
                  type="button"
                >
                  <span className="type-icon" aria-hidden>{vt.icon}</span>
                  <span className="type-name">{t(vt.labelKey)}</span>
                  <span className="type-sub">{t(vt.subLabelKey)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: Specs */}
        {step === 1 && (
          <div className="wizard-body">
            <p className="wizard-instruction">
              {t('fleetWizard.selectType')} <strong>{t(selectedType?.labelKey)}</strong>.
            </p>
            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="fleetId">{t('fleetWizard.fleetId')}</label>
                <input
                  id="fleetId"
                  className={`form-input ${errors.fleetId ? 'has-error' : ''}`}
                  value={form.fleetId}
                  onChange={e => set('fleetId', e.target.value)}
                  placeholder="e.g. SED-04"
                  autoFocus
                />
                {errors.fleetId && <span className="form-error">{errors.fleetId}</span>}
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="licensePlate">{t('fleetWizard.licensePlate')}</label>
                <input
                  id="licensePlate"
                  className={`form-input ${errors.licensePlate ? 'has-error' : ''}`}
                  value={form.licensePlate}
                  onChange={e => set('licensePlate', e.target.value)}
                  placeholder="e.g. B 123 XYZ"
                />
                {errors.licensePlate && <span className="form-error">{errors.licensePlate}</span>}
              </div>
            </div>
            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="seats">{t('fleetWizard.seatingCapacity')}</label>
                <input
                  id="seats"
                  type="number"
                  min="1"
                  max="20"
                  className={`form-input ${errors.seatingCapacity ? 'has-error' : ''}`}
                  value={form.seatingCapacity}
                  onChange={e => set('seatingCapacity', e.target.value)}
                />
                {errors.seatingCapacity && <span className="form-error">{errors.seatingCapacity}</span>}
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="bags">{t('fleetWizard.bagCapacity')}</label>
                <input
                  id="bags"
                  type="number"
                  min="0"
                  max="100"
                  className={`form-input ${errors.bagPieceCapacity ? 'has-error' : ''}`}
                  value={form.bagPieceCapacity}
                  onChange={e => set('bagPieceCapacity', e.target.value)}
                />
                {errors.bagPieceCapacity && <span className="form-error">{errors.bagPieceCapacity}</span>}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Confirm */}
        {step === 2 && (
          <div className="wizard-body">
            <p className="wizard-instruction">{t('fleetWizard.confirmVehicle')}</p>
            <table className="confirm-table">
              <tbody>
                <tr><td className="confirm-label">Type</td><td className="confirm-value">{t(selectedType?.labelKey)}</td></tr>
                <tr><td className="confirm-label">Fleet ID</td><td className="confirm-value mono">{form.fleetId.toUpperCase()}</td></tr>
                <tr><td className="confirm-label">License Plate</td><td className="confirm-value mono">{form.licensePlate.toUpperCase()}</td></tr>
                <tr><td className="confirm-label">Seating Capacity</td><td className="confirm-value">{form.seatingCapacity} seats</td></tr>
                <tr><td className="confirm-label">Bag Capacity</td><td className="confirm-value">{form.bagPieceCapacity} pieces</td></tr>
                <tr><td className="confirm-label">Status</td><td className="confirm-value"><span className="status-active-pill">Active</span></td></tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Footer */}
        <div className="wizard-footer">
          <button className="btn btn-ghost" onClick={cancel} type="button">{t('common.cancel')}</button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step > 0 && (
              <button className="btn btn-ghost" onClick={back} type="button">← {t('common.back')}</button>
            )}
            {step < STEPS.length - 1 ? (
              <button className="btn btn-primary" onClick={advance} type="button">{t('common.next')} →</button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={submit}
                disabled={submitting}
                type="button"
              >
                {submitting ? 'Adding…' : t('common.submit')}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
