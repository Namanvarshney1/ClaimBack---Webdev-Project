import { useEffect, useState } from 'react';
import { warrantiesApi } from '../../api/warranties.api';
import { toIsoDateInput } from '../../utils/formatDate';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const START_RULE_OPTIONS = [
  { value: 'purchase_date', label: 'Purchase date (SRS default)' },
  { value: 'registration_date', label: 'Registration date' },
];

export function PolicyFormModal({ open, onClose, initialPolicy = null, products = [], onSaved }) {
  const isEditing = Boolean(initialPolicy);

  const [form, setForm] = useState({
    name: '',
    policyCode: '',
    category: '',
    durationMonths: 24,
    startRule: 'purchase_date',
    productIds: [],
    coverage: [{ component: 'Standard Product Coverage', durationMonths: 24, notes: '' }],
    exclusionsText: '',
    terms: '',
    effectiveFrom: toIsoDateInput(new Date()),
    effectiveUntil: '',
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (initialPolicy) {
      setForm({
        name: initialPolicy.name || '',
        policyCode: initialPolicy.policyCode || '',
        category: initialPolicy.category || '',
        durationMonths: initialPolicy.durationMonths || 24,
        startRule: initialPolicy.startRule || 'purchase_date',
        productIds: initialPolicy.productIds || [],
        coverage:
          initialPolicy.coverage?.length > 0
            ? initialPolicy.coverage
            : [{ component: 'Standard Product Coverage', durationMonths: initialPolicy.durationMonths || 24, notes: '' }],
        exclusionsText: (initialPolicy.exclusions || []).join('\n'),
        terms: initialPolicy.terms || '',
        effectiveFrom: toIsoDateInput(initialPolicy.effectiveFrom),
        effectiveUntil: toIsoDateInput(initialPolicy.effectiveUntil),
      });
    } else {
      setForm({
        name: '',
        policyCode: '',
        category: '',
        durationMonths: 24,
        startRule: 'purchase_date',
        productIds: [],
        coverage: [{ component: 'Standard Product Coverage', durationMonths: 24, notes: '' }],
        exclusionsText: 'Liquid or physical impact damage\nUnauthorized third-party modification',
        terms: 'Covers manufacturing and hardware defects under normal consumer use.',
        effectiveFrom: toIsoDateInput(new Date()),
        effectiveUntil: '',
      });
    }
  }, [open, initialPolicy]);

  function toggleProduct(pid) {
    setForm((prev) => {
      const exists = prev.productIds.includes(pid);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== pid)
          : [...prev.productIds, pid],
      };
    });
  }

  function updateCoverageRow(idx, field, val) {
    setForm((prev) => ({
      ...prev,
      coverage: prev.coverage.map((row, i) => (i === idx ? { ...row, [field]: val } : row)),
    }));
  }

  function addCoverageRow() {
    setForm((prev) => ({
      ...prev,
      coverage: [...prev.coverage, { component: '', durationMonths: 12, notes: '' }],
    }));
  }

  function removeCoverageRow(idx) {
    setForm((prev) => ({
      ...prev,
      coverage: prev.coverage.filter((_, i) => i !== idx),
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    if (form.name.trim().length < 2) {
      setErrorMsg('Policy name must be at least 2 characters.');
      return;
    }
    if (!isEditing && form.policyCode.trim().length < 2) {
      setErrorMsg('Policy code must be at least 2 characters.');
      return;
    }
    const durationNum = Number(form.durationMonths);
    if (!Number.isInteger(durationNum) || durationNum < 1 || durationNum > 120) {
      setErrorMsg('Warranty duration must be a whole number between 1 and 120 months.');
      return;
    }
    if (form.productIds.length === 0 && !form.category.trim()) {
      setErrorMsg('Select at least one covered product or enter a product category.');
      return;
    }
    if (!form.effectiveFrom) {
      setErrorMsg('Effective from date is required.');
      return;
    }
    if (form.effectiveUntil && new Date(form.effectiveUntil) < new Date(form.effectiveFrom)) {
      setErrorMsg('Effective until date must be on or after the effective from date.');
      return;
    }
    if (form.terms.trim().length < 5) {
      setErrorMsg('Policy terms summary must be at least 5 characters.');
      return;
    }

    const blankComponentTier = form.coverage.find(
      (c) => !c.component.trim() && (c.notes.trim() || Number(c.durationMonths) !== 12)
    );
    if (blankComponentTier) {
      setErrorMsg('Every component coverage row must include a component name or be removed.');
      return;
    }

    const exclusions = form.exclusionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const coverage = form.coverage
      .filter((c) => c.component.trim())
      .map((c) => ({
        component: c.component.trim(),
        durationMonths: Math.max(1, Number(c.durationMonths) || durationNum),
        notes: (c.notes || '').trim(),
      }));

    const payload = {
      name: form.name.trim(),
      ...(isEditing ? {} : { policyCode: form.policyCode.trim().toUpperCase() }),
      category: form.category.trim(),
      durationMonths: Number(form.durationMonths),
      startRule: form.startRule,
      productIds: form.productIds,
      coverage,
      exclusions,
      terms: form.terms.trim(),
      effectiveFrom: form.effectiveFrom,
      effectiveUntil: form.effectiveUntil ? form.effectiveUntil : null,
    };

    setSaving(true);
    try {
      const res = isEditing
        ? await warrantiesApi.updatePolicy(initialPolicy.id, payload)
        : await warrantiesApi.createPolicy(payload);
      onSaved?.(res.data.policy);
      onClose?.();
    } catch (err) {
      setErrorMsg(err.errors?.[0]?.message || err.message || 'Unable to save warranty policy.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit Warranty Policy (v${initialPolicy.policyVersion} → v${initialPolicy.policyVersion + 1})` : 'Create Warranty Policy'}
      subtitle="Edits create a new policy version without altering historical registered product coverage."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <Input
            id="pol-name"
            label="Policy name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Extended Laptop Protection"
            required
          />
          <Input
            id="pol-code"
            label="Policy code"
            value={form.policyCode}
            onChange={(e) => setForm((p) => ({ ...p, policyCode: e.target.value }))}
            placeholder="e.g. NT-LAP-36M"
            className="font-mono text-mono-sm uppercase"
            disabled={isEditing}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <Input
            id="pol-duration"
            label="Duration (months)"
            type="number"
            min={1}
            max={240}
            value={form.durationMonths}
            onChange={(e) => setForm((p) => ({ ...p, durationMonths: e.target.value }))}
            required
          />
          <Select
            id="pol-start-rule"
            label="Start rule"
            value={form.startRule}
            onChange={(e) => setForm((p) => ({ ...p, startRule: e.target.value }))}
            options={START_RULE_OPTIONS}
          />
          <Input
            id="pol-category"
            label="Category (optional)"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            placeholder="e.g. Laptops"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <Input
            id="pol-from"
            label="Effective from"
            type="date"
            value={form.effectiveFrom}
            onChange={(e) => setForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
            required
          />
          <Input
            id="pol-until"
            label="Effective until (optional)"
            type="date"
            value={form.effectiveUntil}
            onChange={(e) => setForm((p) => ({ ...p, effectiveUntil: e.target.value }))}
          />
        </div>

        {/* Product Association */}
        <div className="p-gutter-md rounded bg-surface-sidebar border border-outline flex flex-col gap-gutter-xs">
          <p className="font-title text-title-sm text-on-surface">Eligible Products</p>
          {products.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-muted">
              No catalog products found. Specify a category above or add products first.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs max-h-36 overflow-y-auto pt-1">
              {products.map((prod) => (
                <label
                  key={prod.id}
                  className="inline-flex items-center gap-gutter-sm cursor-pointer text-body-sm text-on-surface"
                >
                  <input
                    type="checkbox"
                    checked={form.productIds.includes(prod.id)}
                    onChange={() => toggleProduct(prod.id)}
                    className="w-4 h-4 rounded-sm bg-surface border-outline text-primary focus:ring-secondary focus:ring-offset-0"
                  />
                  <span className="truncate">
                    {prod.name} <span className="font-mono text-mono-sm text-on-surface-muted">({prod.modelNumber})</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Component Coverage Tiers (FR-WAR-02) */}
        <div className="p-gutter-md rounded bg-surface-sidebar border border-outline flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <p className="font-title text-title-sm text-on-surface">Component Coverage Periods</p>
            <Button variant="ghost" size="sm" onClick={addCoverageRow}>
              + Add tier
            </Button>
          </div>
          {form.coverage.map((row, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-6 gap-gutter-sm items-end">
              <Input
                label="Component"
                value={row.component}
                onChange={(e) => updateCoverageRow(idx, 'component', e.target.value)}
                placeholder="e.g. Battery"
                containerClassName="sm:col-span-3"
              />
              <Input
                label="Months"
                type="number"
                min={1}
                max={240}
                value={row.durationMonths}
                onChange={(e) => updateCoverageRow(idx, 'durationMonths', e.target.value)}
                containerClassName="sm:col-span-2"
              />
              <Button
                variant="danger"
                size="sm"
                onClick={() => removeCoverageRow(idx)}
                disabled={form.coverage.length <= 1}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="pol-exclusions" className="font-label text-label-md text-on-surface">
              Exclusions (one per line)
            </label>
            <textarea
              id="pol-exclusions"
              rows={3}
              value={form.exclusionsText}
              onChange={(e) => setForm((p) => ({ ...p, exclusionsText: e.target.value }))}
              className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="pol-terms" className="font-label text-label-md text-on-surface">
              Terms and conditions
            </label>
            <textarea
              id="pol-terms"
              rows={3}
              value={form.terms}
              onChange={(e) => setForm((p) => ({ ...p, terms: e.target.value }))}
              className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
              required
            />
          </div>
        </div>

        {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

        <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEditing ? 'Save new policy version' : 'Create warranty policy'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
