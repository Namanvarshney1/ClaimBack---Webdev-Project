import { useEffect, useState } from 'react';
import { productsApi } from '../../api/products.api';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const CATEGORY_OPTIONS = [
  { value: 'Laptops', label: 'Laptops' },
  { value: 'Smartphones', label: 'Smartphones' },
  { value: 'Tablets', label: 'Tablets' },
  { value: 'Monitors', label: 'Monitors' },
  { value: 'Computer accessories', label: 'Computer accessories' },
  { value: 'Electronic peripherals', label: 'Electronic peripherals' },
];

const THUMBNAIL_OPTIONS = [
  { value: 'laptop', label: 'Laptop / Monitor' },
  { value: 'phone', label: 'Smartphone' },
  { value: 'tablet', label: 'Tablet' },
  { value: 'audio', label: 'Audio / Peripheral' },
];

const UNIQUENESS_OPTIONS = [
  { value: 'manufacturer_product', label: 'Unique per Manufacturer & Product' },
  { value: 'manufacturer', label: 'Unique across Manufacturer' },
  { value: 'global', label: 'Globally Unique' },
];

export function ProductFormModal({ open, onClose, initialProduct = null, onSaved }) {
  const isEditing = Boolean(initialProduct);

  const [form, setForm] = useState({
    name: '',
    brand: '',
    category: 'Laptops',
    modelNumber: '',
    description: '',
    image: 'laptop',
    serialRequired: true,
    uniquenessScope: 'manufacturer_product',
    serialPattern: '',
    exampleFormat: '',
    specKey: '',
    specVal: '',
    specifications: {},
    isVisible: true,
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (initialProduct) {
      setForm({
        name: initialProduct.name || '',
        brand: initialProduct.brand || '',
        category: initialProduct.category || 'Laptops',
        modelNumber: initialProduct.modelNumber || '',
        description: initialProduct.description || '',
        image: initialProduct.image || 'laptop',
        serialRequired: initialProduct.serialNumberRules?.required !== false,
        uniquenessScope: initialProduct.serialNumberRules?.uniquenessScope || 'manufacturer_product',
        serialPattern: initialProduct.serialNumberRules?.pattern || '',
        exampleFormat: initialProduct.serialNumberRules?.exampleFormat || '',
        specKey: '',
        specVal: '',
        specifications: initialProduct.specifications || {},
        isVisible: initialProduct.isVisible !== false,
      });
    } else {
      setForm({
        name: '',
        brand: '',
        category: 'Laptops',
        modelNumber: '',
        description: '',
        image: 'laptop',
        serialRequired: true,
        uniquenessScope: 'manufacturer_product',
        serialPattern: '',
        exampleFormat: '',
        specKey: '',
        specVal: '',
        specifications: {},
        isVisible: true,
      });
    }
  }, [open, initialProduct]);

  function addSpec() {
    const k = form.specKey.trim();
    const v = form.specVal.trim();
    if (!k || !v) return;
    setForm((prev) => ({
      ...prev,
      specifications: { ...prev.specifications, [k]: v },
      specKey: '',
      specVal: '',
    }));
  }

  function removeSpec(key) {
    setForm((prev) => {
      const next = { ...prev.specifications };
      delete next[key];
      return { ...prev, specifications: next };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    if (form.name.trim().length < 2) {
      setErrorMsg('Product name must be at least 2 characters.');
      return;
    }
    if (!form.brand.trim() || form.modelNumber.trim().length < 2) {
      setErrorMsg('Brand and model number (min 2 characters) are required.');
      return;
    }
    if (form.description.trim().length < 5) {
      setErrorMsg('Product description must be at least 5 characters.');
      return;
    }
    if (form.serialPattern.trim()) {
      try {
        new RegExp(form.serialPattern.trim());
      } catch {
        setErrorMsg('Serial number validation pattern must be a valid regular expression.');
        return;
      }
    }

    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category,
      modelNumber: form.modelNumber.trim(),
      description: form.description.trim(),
      image: form.image,
      specifications: form.specifications,
      isVisible: form.isVisible,
      serialNumberRules: {
        required: form.serialRequired,
        uniquenessScope: form.uniquenessScope,
        pattern: form.serialPattern.trim(),
        exampleFormat: form.exampleFormat.trim(),
      },
    };

    setSaving(true);
    try {
      const res = isEditing
        ? await productsApi.update(initialProduct.id, payload)
        : await productsApi.create(payload);
      onSaved?.(res.data.product);
      onClose?.();
    } catch (err) {
      setErrorMsg(err.errors?.[0]?.message || err.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Product' : 'Add New Product'}
      subtitle="Configure product catalog metadata and serial-number validation rules."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <Input
            id="prod-name"
            label="Product name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. NovaBook Studio 16"
            required
          />
          <Input
            id="prod-brand"
            label="Brand"
            value={form.brand}
            onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
            placeholder="e.g. NovaTech"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <Select
            id="prod-category"
            label="Category"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            options={CATEGORY_OPTIONS}
          />
          <Input
            id="prod-model"
            label="Model number"
            value={form.modelNumber}
            onChange={(e) => setForm((p) => ({ ...p, modelNumber: e.target.value }))}
            placeholder="e.g. NBS16-2026"
            className="font-mono text-mono-sm"
            required
          />
          <Select
            id="prod-image"
            label="Thumbnail icon"
            value={form.image}
            onChange={(e) => setForm((p) => ({ ...p, image: e.target.value }))}
            options={THUMBNAIL_OPTIONS}
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="prod-desc" className="font-label text-label-md text-on-surface">
            Description
          </label>
          <textarea
            id="prod-desc"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Hardware specifications and warranty scope summary..."
            className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface placeholder-on-surface-muted/60 font-body text-body-md focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
            required
          />
        </div>

        {/* Serial Number Rules */}
        <div className="p-gutter-md rounded bg-surface-sidebar border border-outline flex flex-col gap-gutter-sm">
          <p className="font-title text-title-sm text-on-surface">Serial Number Validation Rules</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <Select
              id="prod-scope"
              label="Uniqueness scope"
              value={form.uniquenessScope}
              onChange={(e) => setForm((p) => ({ ...p, uniquenessScope: e.target.value }))}
              options={UNIQUENESS_OPTIONS}
            />
            <Input
              id="prod-example"
              label="Example serial format"
              value={form.exampleFormat}
              onChange={(e) => setForm((p) => ({ ...p, exampleFormat: e.target.value }))}
              placeholder="e.g. NBS16-2026-0041"
              className="font-mono text-mono-sm"
            />
          </div>
          <Input
            id="prod-pattern"
            label="Regex pattern (optional)"
            value={form.serialPattern}
            onChange={(e) => setForm((p) => ({ ...p, serialPattern: e.target.value }))}
            placeholder="e.g. ^[A-Z0-9-]{6,24}$"
            className="font-mono text-mono-sm"
          />
          <div className="flex flex-wrap gap-gutter-lg pt-gutter-xs">
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.serialRequired}
                onChange={(e) => setForm((p) => ({ ...p, serialRequired: e.target.checked }))}
                className="w-4 h-4 rounded-sm bg-surface border-outline text-primary focus:ring-secondary focus:ring-offset-0"
              />
              <span className="font-body text-body-sm text-on-surface">Serial number required</span>
            </label>
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.isVisible}
                onChange={(e) => setForm((p) => ({ ...p, isVisible: e.target.checked }))}
                className="w-4 h-4 rounded-sm bg-surface border-outline text-primary focus:ring-secondary focus:ring-offset-0"
              />
              <span className="font-body text-body-sm text-on-surface">
                Visible in public registration catalog
              </span>
            </label>
          </div>
        </div>

        {/* Specifications Builder */}
        <div className="p-gutter-md rounded bg-surface-sidebar border border-outline flex flex-col gap-gutter-sm">
          <p className="font-title text-title-sm text-on-surface">Specifications (optional)</p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-gutter-sm items-end">
            <Input
              id="spec-key"
              label="Attribute"
              value={form.specKey}
              onChange={(e) => setForm((p) => ({ ...p, specKey: e.target.value }))}
              placeholder="e.g. Display"
              containerClassName="sm:col-span-2"
            />
            <Input
              id="spec-val"
              label="Value"
              value={form.specVal}
              onChange={(e) => setForm((p) => ({ ...p, specVal: e.target.value }))}
              placeholder="e.g. 16-inch OLED"
              containerClassName="sm:col-span-2"
            />
            <Button variant="secondary" size="md" onClick={addSpec}>
              Add
            </Button>
          </div>
          {Object.keys(form.specifications).length > 0 && (
            <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
              {Object.entries(form.specifications).map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded bg-surface-card border border-outline font-body text-body-sm text-on-surface"
                >
                  <span className="text-on-surface-muted">{k}:</span>
                  <span>{v}</span>
                  <button
                    type="button"
                    onClick={() => removeSpec(k)}
                    aria-label={`Remove ${k}`}
                    className="text-on-surface-muted hover:text-error cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

        <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEditing ? 'Save product changes' : 'Create product'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
