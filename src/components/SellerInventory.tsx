import React, { useEffect, useRef, useState } from 'react';
import { Upload, Calculator } from 'lucide-react';
import { api, uploadImage } from '../lib/api';
import CertificateOfAuthenticityModal from './CertificateOfAuthenticityModal';
import { formatPaise } from '../../shared/pricing';
import {
  AVAILABILITY_OPTIONS,
  FRAMING_STATES,
  MEDIUM_TIERS,
  MOVEMENT_TAGS,
  PANEL_FORMATS,
  SUBSTRATES,
  scaleBandForLongestSide,
} from '../data/taxonomy';
import type { Artwork, PayoutBreakdown, PricingBreakdown, PublicSettings } from '../lib/types';

interface SellerInventoryProps {
  getToken: () => Promise<string | null>;
  artworks: Artwork[];
  onChanged: () => void;
}

interface FormState {
  title: string;
  description: string;
  mediumTier: string;
  mediumSubvariant: string;
  substrate: string;
  panelFormat: string;
  framingState: string;
  movementTag: string;
  widthIn: string;
  heightIn: string;
  colorPalette: string;
  orientation: string;
  weightKg: string;
  dispatchLeadDays: string;
  availability: string;
  priceExpectedRupees: string;
  roundEnabled: boolean;
  creationYear: string;
  completionDate: string;
  editionDetails: string;
  signatureLocation: string;
  storageAdvice: string;
  imageUrl: string;
  versoScanUrl: string;
}

const emptyForm: FormState = {
  title: '',
  description: '',
  mediumTier: 'oil',
  mediumSubvariant: '',
  substrate: 'stretched_cotton',
  panelFormat: 'single',
  framingState: 'gallery_wrap',
  movementTag: 'neo_abstract_minimalist',
  widthIn: '24',
  heightIn: '36',
  colorPalette: '',
  orientation: 'landscape',
  weightKg: '5',
  dispatchLeadDays: '7',
  availability: 'drop_01',
  priceExpectedRupees: '',
  roundEnabled: true,
  creationYear: '',
  completionDate: '',
  editionDetails: 'Original (1/1)',
  signatureLocation: '',
  storageAdvice: '',
  imageUrl: '',
  versoScanUrl: '',
};

/** Seller inventory manager: create/edit/archive artworks with image upload. */
export default function SellerInventory({ getToken, artworks, onChanged }: SellerInventoryProps) {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [preview, setPreview] = useState<(PricingBreakdown & { payout?: PayoutBreakdown }) | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [coaArtwork, setCoaArtwork] = useState<Artwork | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const versoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .get<{ settings: PublicSettings }>('/api/settings/public')
      .then((d) => setSettings(d.settings))
      .catch(() => undefined);
  }, []);

  // Live pricing preview from the server (single source of truth).
  useEffect(() => {
    const rupees = Number(form.priceExpectedRupees);
    if (!rupees || rupees <= 0) {
      setPreview(null);
      return;
    }
    const t = setTimeout(() => {
      api
        .post<{ settings: PublicSettings; pricing: PricingBreakdown; payout: PayoutBreakdown }>(
          '/api/pricing/preview',
          {
            expectedEarnings: Math.round(rupees * 100),
            roundTo100: form.roundEnabled,
          },
        )
        .then((d) => {
          setSettings(d.settings);
          setPreview({ ...d.pricing, payout: d.payout });
        })
        .catch(() => setPreview(null));
    }, 250);
    return () => clearTimeout(t);
  }, [form.priceExpectedRupees, form.roundEnabled]);

  const set = (key: keyof FormState, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'imageUrl' | 'versoScanUrl',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const token = await getToken();
      const url = await uploadImage(file, token ?? '');
      set(target, url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const validate = (): string | null => {
    if (!form.title.trim()) return 'Please enter an artwork title.';
    if (!form.imageUrl) return 'Please upload an artwork image.';
    const rupees = Number(form.priceExpectedRupees);
    if (!rupees || rupees <= 0) return 'Enter the amount you want to earn (₹).';
    if (!form.widthIn || !form.heightIn) return 'Please enter dimensions in inches.';
    if (!form.creationYear)
      return 'Please enter the year of creation (for the Certificate of Authenticity).';
    return null;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const token = await getToken();
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        mediumTier: form.mediumTier,
        mediumSubvariant: form.mediumSubvariant || undefined,
        substrate: form.substrate,
        panelFormat: form.panelFormat,
        framingState: form.framingState,
        movementTag: form.movementTag,
        widthIn: Number(form.widthIn),
        heightIn: Number(form.heightIn),
        scaleBand: scaleBandForLongestSide(Math.max(Number(form.widthIn), Number(form.heightIn))),
        colorPalette: form.colorPalette
          ? form.colorPalette
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined,
        orientation: form.orientation || undefined,
        weightKg: Number(form.weightKg) || 5,
        dispatchLeadDays: Number(form.dispatchLeadDays) || 7,
        availability: form.availability,
        priceExpected: Math.round(Number(form.priceExpectedRupees) * 100),
        roundEnabled: form.roundEnabled,
        imageUrl: form.imageUrl,
        versoScanUrl: form.versoScanUrl || undefined,
        creationYear: form.creationYear,
        completionDate: form.completionDate || undefined,
        editionDetails: form.editionDetails || undefined,
        signatureLocation: form.signatureLocation || undefined,
        storageAdvice: form.storageAdvice || undefined,
      };
      if (editingId) {
        await api.put(`/api/artworks/${editingId}`, payload, token);
      } else {
        await api.post('/api/artworks', payload, token);
      }
      setForm(emptyForm);
      setEditingId(null);
      onChanged();
    } catch (err2) {
      setError(err2 instanceof Error ? err2.message : 'Could not publish the artwork.');
    } finally {
      setPublishing(false);
    }
  };

  const startEdit = (art: Artwork) => {
    setEditingId(art.id);
    setForm({
      title: art.title,
      description: art.description ?? '',
      mediumTier: art.mediumTier,
      mediumSubvariant: art.mediumSubvariant ?? '',
      substrate: art.substrate,
      panelFormat: art.panelFormat,
      framingState: art.framingState,
      movementTag: art.movementTag,
      widthIn: String(art.widthIn),
      heightIn: String(art.heightIn),
      colorPalette: art.colorPalette ? JSON.parse(art.colorPalette).join(', ') : '',
      orientation: art.orientation ?? 'landscape',
      weightKg: String(art.weightKg),
      dispatchLeadDays: String(art.dispatchLeadDays ?? 7),
      availability: art.availability,
      priceExpectedRupees: String((art.priceExpected / 100).toFixed(0)),
      roundEnabled: art.roundEnabled,
      creationYear: art.creationYear ?? '',
      completionDate: art.completionDate ?? '',
      editionDetails: art.editionDetails ?? '',
      signatureLocation: art.signatureLocation ?? '',
      storageAdvice: art.storageAdvice ?? '',
      imageUrl: art.imageUrl ?? '',
      versoScanUrl: art.versoScanUrl ?? '',
    });
  };

  const handleArchive = async (art: Artwork) => {
    if (!confirm(`Archive "${art.title}"? It will no longer appear in the catalog.`)) return;
    try {
      const token = await getToken();
      await api.del(`/api/artworks/${art.id}`, token);
      onChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not archive artwork.');
    }
  };

  const inputCls =
    'w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors';
  const labelCls = 'block text-xs uppercase tracking-wider mb-2 opacity-70';

  return (
    <div className="space-y-10">
      {/* Add / Edit form */}
      <div className="bg-theme-card border border-theme-border p-6 md:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h3 className="font-display text-2xl">
            {editingId ? 'Edit Artwork' : 'Add New Artwork'}
          </h3>
          {editingId && (
            <button
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
              className="text-xs uppercase tracking-widest text-theme-accent hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handlePublish} className="space-y-8">
          {/* Image */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Artwork Image *</label>
              <div
                onClick={() => fileRef.current?.click()}
                className="border border-dashed border-theme-border p-6 text-center cursor-pointer hover:border-theme-accent transition-colors min-h-[140px] flex flex-col items-center justify-center"
              >
                {form.imageUrl ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={form.imageUrl}
                    alt="Artwork preview"
                    className="max-h-32 mb-2 border border-theme-border"
                  />
                ) : (
                  <Upload size={24} className="opacity-40 mb-2" />
                )}
                <span className="text-xs opacity-70">
                  {uploading ? 'Uploading...' : 'Upload artwork photo'}
                </span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleImage(e, 'imageUrl')}
              />
            </div>
            <div>
              <label className={labelCls}>Verso Scan (Back of Canvas)</label>
              <div
                onClick={() => versoRef.current?.click()}
                className="border border-dashed border-theme-border p-6 text-center cursor-pointer hover:border-theme-accent transition-colors min-h-[140px] flex flex-col items-center justify-center"
              >
                {form.versoScanUrl ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={form.versoScanUrl}
                    alt="Verso preview"
                    className="max-h-32 mb-2 border border-theme-border"
                  />
                ) : (
                  <Upload size={24} className="opacity-40 mb-2" />
                )}
                <span className="text-xs opacity-70">
                  {uploading ? 'Uploading...' : 'Signature, title & year on the reverse'}
                </span>
              </div>
              <input
                ref={versoRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleImage(e, 'versoScanUrl')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Title *</label>
              <input
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                className={inputCls}
                placeholder="e.g. Monsoon Interlude"
              />
            </div>
            <div>
              <label className={labelCls}>Movement / Style</label>
              <select
                value={form.movementTag}
                onChange={(e) => set('movementTag', e.target.value)}
                className={inputCls}
              >
                {MOVEMENT_TAGS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              rows={3}
              className={`${inputCls} resize-none`}
              placeholder="Tell collectors about this work..."
            />
          </div>

          {/* Pricing calculator */}
          <div className="border border-theme-border bg-theme-bg/50 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Calculator size={18} className="text-theme-accent" />
              <h4 className="font-sans font-semibold text-sm uppercase tracking-widest">
                Earnings Calculator
              </h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>1. Desired Net Earnings (₹) *</label>
                <input
                  type="number"
                  min={1}
                  value={form.priceExpectedRupees}
                  onChange={(e) => set('priceExpectedRupees', e.target.value)}
                  className={inputCls}
                  placeholder="What you want to earn"
                />
                <label className="flex items-center gap-2 mt-3 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.roundEnabled}
                    onChange={(e) => set('roundEnabled', e.target.checked)}
                    className="accent-theme-accent"
                  />
                  Round up price to nearest ₹100
                </label>
              </div>
              <div className="text-sm space-y-2">
                {preview ? (
                  <>
                    <div className="flex justify-between">
                      <span className="opacity-70">Your earnings</span>
                      <span className="font-medium">{formatPaise(preview.expectedEarnings)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="opacity-70">
                        Creative Nook commission ({(settings?.commissionBps ?? 4000) / 100}%)
                      </span>
                      <span className="font-medium">+ {formatPaise(preview.commissionAmount)}</span>
                    </div>
                    {preview.roundingDelta > 0 && (
                      <div className="flex justify-between">
                        <span className="opacity-70">₹100 round-up</span>
                        <span className="font-medium">+ {formatPaise(preview.roundingDelta)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-theme-border pt-2">
                      <span className="opacity-70">Price (pre-GST)</span>
                      <span className="font-semibold text-theme-accent">
                        {formatPaise(preview.preGstPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="opacity-70">
                        GST ({(settings?.gstRateBps ?? 1200) / 100}%) - paid by customer
                      </span>
                      <span>{formatPaise(preview.gstAmount)}</span>
                    </div>
                    <div className="flex justify-between border-t border-theme-border pt-2">
                      <span className="font-semibold uppercase tracking-wider text-xs">
                        Final price customer pays
                      </span>
                      <span className="font-semibold">{formatPaise(preview.customerTotal)}</span>
                    </div>
                    {preview.payout && (
                      <div className="flex justify-between text-xs">
                        <span className="opacity-60">
                          Payout after delivery: {formatPaise(preview.payout.netPayout)}
                        </span>
                        <span className="opacity-60">
                          TDS {formatPaise(preview.payout.tdsAmount)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm opacity-60">
                    Enter your desired earnings to see the live price breakdown.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Taxonomy */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className={labelCls}>Medium (Institutional Tier)</label>
              <select
                value={form.mediumTier}
                onChange={(e) => set('mediumTier', e.target.value)}
                className={inputCls}
              >
                {MEDIUM_TIERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] opacity-60 mt-1">
                {MEDIUM_TIERS.find((t) => t.id === form.mediumTier)?.positioning}
              </p>
            </div>
            <div>
              <label className={labelCls}>Sub-variant</label>
              <input
                value={form.mediumSubvariant}
                onChange={(e) => set('mediumSubvariant', e.target.value)}
                className={inputCls}
                placeholder="e.g. Heavy Impasto"
              />
            </div>
            <div>
              <label className={labelCls}>Substrate</label>
              <select
                value={form.substrate}
                onChange={(e) => set('substrate', e.target.value)}
                className={inputCls}
              >
                {SUBSTRATES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Panel Format</label>
              <select
                value={form.panelFormat}
                onChange={(e) => set('panelFormat', e.target.value)}
                className={inputCls}
              >
                {PANEL_FORMATS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Framing State</label>
              <select
                value={form.framingState}
                onChange={(e) => set('framingState', e.target.value)}
                className={inputCls}
              >
                {FRAMING_STATES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Availability</label>
              <select
                value={form.availability}
                onChange={(e) => set('availability', e.target.value)}
                className={inputCls}
              >
                {AVAILABILITY_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dimensions & logistics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <label className={labelCls}>Width (inches)</label>
              <input
                type="number"
                value={form.widthIn}
                onChange={(e) => set('widthIn', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Height (inches)</label>
              <input
                type="number"
                value={form.heightIn}
                onChange={(e) => set('heightIn', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Weight (kg)</label>
              <input
                type="number"
                value={form.weightKg}
                onChange={(e) => set('weightKg', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Dispatch Lead (days)</label>
              <input
                type="number"
                value={form.dispatchLeadDays}
                onChange={(e) => set('dispatchLeadDays', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {/* COA / Genesis */}
          <div className="border-t border-theme-border pt-6">
            <h4 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4">
              Certificate of Authenticity
            </h4>
            <p className="text-xs opacity-70 mb-6">
              Provide accurate legal details for the auto-generated Certificate of Authenticity
              provided to buyers.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Year of Creation *</label>
                <input
                  value={form.creationYear}
                  onChange={(e) => set('creationYear', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. 2026"
                />
              </div>
              <div>
                <label className={labelCls}>Completion Date</label>
                <input
                  type="date"
                  value={form.completionDate}
                  onChange={(e) => set('completionDate', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Edition Details</label>
                <input
                  value={form.editionDetails}
                  onChange={(e) => set('editionDetails', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Original (1/1)"
                />
              </div>
              <div>
                <label className={labelCls}>Signature Location</label>
                <input
                  value={form.signatureLocation}
                  onChange={(e) => set('signatureLocation', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Signed on the bottom right and reverse"
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Display & Storage Advice</label>
                <textarea
                  value={form.storageAdvice}
                  onChange={(e) => set('storageAdvice', e.target.value)}
                  rows={2}
                  className={`${inputCls} resize-none`}
                  placeholder="e.g. Avoid direct sunlight; wipe with a soft dry cloth only."
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded text-red-500 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={publishing || uploading}
            className="w-full bg-theme-accent text-white py-4 text-sm font-bold uppercase tracking-widest hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {publishing ? 'Publishing...' : editingId ? 'Save Changes' : 'Publish to Gallery'}
          </button>
        </form>
      </div>

      {/* Existing artworks */}
      <div>
        <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4 border-b border-theme-border pb-2">
          Your Inventory ({artworks.length})
        </h3>
        {artworks.length === 0 ? (
          <p className="text-sm opacity-60">No artworks yet. Publish your first work above.</p>
        ) : (
          <div className="space-y-3">
            {artworks.map((art) => (
              <div
                key={art.id}
                className="flex flex-col sm:flex-row sm:items-center gap-4 border border-theme-border bg-theme-card p-4"
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={art.imageUrl ?? '/creativenooklogo.svg'}
                    alt={art.title}
                    className="w-16 h-16 object-cover border border-theme-border shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-lg truncate">{art.title}</p>
                    <p className="text-xs opacity-70 truncate">
                      {art.sku} · {formatPaise(art.preGstPrice)} + GST ·{' '}
                      <span className="uppercase">{art.status}</span>
                    </p>
                    {art.touchDryLockedUntil && new Date(art.touchDryLockedUntil) > new Date() && (
                      <p className="text-[11px] text-theme-accent">
                        Touch-dry window until {art.touchDryLockedUntil.slice(0, 10)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {art.status === 'sold' && (
                    <button
                      onClick={() => setCoaArtwork(art)}
                      className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                      title="Certificate of Authenticity (PDF)"
                    >
                      Certificate
                    </button>
                  )}
                  <button
                    onClick={() => startEdit(art)}
                    className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleArchive(art)}
                    className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest text-red-500 hover:border-red-500 transition-colors"
                  >
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CertificateOfAuthenticityModal
        isOpen={coaArtwork !== null}
        artwork={coaArtwork}
        onClose={() => setCoaArtwork(null)}
        getToken={getToken}
      />
    </div>
  );
}
