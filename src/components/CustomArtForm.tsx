import { logger } from '../lib/logger';
import React, { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import { compressImage } from '../lib/imageUtils';
import { api } from '../lib/api';
import { MEDIUM_TIERS, VALUATION_BANDS, type Option } from '../../shared/taxonomy';

// Commission categories mirror the catalog taxonomy (art mediums only).
const CATEGORY_OPTIONS: Option[] = [
  { id: 'any', label: 'Any medium' },
  ...MEDIUM_TIERS.map((tier) => ({ id: tier.id, label: tier.label })),
];

// Budget ranges mirror the catalog valuation bands (pre-GST price bands).
const BUDGET_OPTIONS: Option[] = [
  ...VALUATION_BANDS.map((band) => ({ id: band.id, label: band.label })),
  { id: 'flexible', label: 'Flexible' },
];

interface CustomArtFormProps {
  user: { id: string; email: string; name: string } | null;
  getToken: () => Promise<string | null>;
  onBackToGallery: () => void;
}

/** Custom art commission request form (persists to D1 via /api/custom-requests). */
export default function CustomArtForm({ user, getToken, onBackToGallery }: CustomArtFormProps) {
  const [formData, setFormData] = useState({
    name: user?.name || user?.email?.split('@')[0] || '',
    email: user?.email || '',
    phone: '',
    category: CATEGORY_OPTIONS[0].id,
    budget: 'flexible',
    description: '',
    image: null as File | null,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successId, setSuccessId] = useState<string | null>(null);

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      name: user?.name || user?.email?.split('@')[0] || prev.name || '',
      email: user?.email || prev.email || '',
    }));
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.description.length < 20) {
      alert('Please provide a more detailed description (minimum 20 characters).');
      return;
    }

    setIsSubmitting(true);

    try {
      const requestNum = `CN-${Date.now()}`;

      let imageBase64 = null;
      if (formData.image) {
        try {
          imageBase64 = await compressImage(formData.image);
        } catch (err) {
          logger.error('Image compression failed', err);
        }
      }

      const requestData = {
        requestId: requestNum,
        ...formData,
        image: imageBase64,
        userId: user?.id,
        submittedAt: new Date().toISOString(),
      };

      // Save to local storage as requested
      const existing = JSON.parse(localStorage.getItem('customRequests') || '[]');
      localStorage.setItem('customRequests', JSON.stringify([...existing, requestData]));

      // Also save to the database (D1 via the Cloudflare Worker)
      try {
        const token = await getToken();
        await api.post('/api/custom-requests', requestData, token);
      } catch (dbErr) {
        logger.warn('Database save failed; saved locally', dbErr);
      }

      setSuccessId(requestNum);
    } catch (err) {
      logger.error('Custom art request failed', err);
      alert('Failed to submit request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (successId) {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-theme-card border border-theme-border w-full max-w-md relative p-8 shadow-2xl rounded-sm text-center">
          <div className="w-16 h-16 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check size={32} />
          </div>
          <h2 className="font-display text-3xl mb-4">Request Received!</h2>
          <p className="text-sm opacity-80 mb-6 leading-relaxed">
            Your request has been recorded with Request Number{' '}
            <strong className="text-theme-accent">[{successId}]</strong>. Our curator will review
            your vision and connect you with the perfect artist within 48 hours. We will contact you
            via email or phone shortly.
          </p>
          <button
            onClick={onBackToGallery}
            className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity"
          >
            Back to Gallery
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-12 px-4 animate-fade-in">
      <div className="text-center mb-12">
        <h1 className="font-display text-4xl mb-4">Commission a Bespoke Piece</h1>
        <p className="opacity-70 max-w-lg mx-auto">
          Tell us your vision, and one of our curated artists will bring it to life.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-theme-card border border-theme-border p-8 shadow-sm space-y-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Full Name *
            </label>
            <input
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Email Address *
            </label>
            <input
              required
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Phone Number *
            </label>
            <div className="flex">
              <span className="bg-theme-border px-3 py-3 text-sm flex items-center border border-r-0 border-theme-border">
                +91
              </span>
              <input
                required
                type="tel"
                placeholder="10-digit number"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Art Category
            </label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full bg-theme-bg border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Budget Range
            </label>
            <select
              value={formData.budget}
              onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
              className="w-full bg-theme-bg border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
            >
              {BUDGET_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
            Description / Requirements *
          </label>
          <textarea
            required
            minLength={20}
            rows={5}
            placeholder="Describe your vision. What colors, size, theme, or mood are you looking for? The more details, the better."
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors resize-none"
          />
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
            Reference Image (Optional)
          </label>
          <input
            type="file"
            accept="image/png, image/jpeg, image/webp"
            onChange={(e) =>
              setFormData({ ...formData, image: e.target.files ? e.target.files[0] : null })
            }
            className="w-full bg-transparent border border-theme-border p-2 text-sm file:mr-4 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-xs file:font-semibold file:bg-theme-text file:text-theme-bg hover:file:opacity-90"
          />
          {formData.image && (
            <p className="text-xs opacity-70 mt-2 flex items-center gap-2">
              <Check size={12} className="text-green-500" /> {formData.image.name}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-theme-accent text-white py-4 text-sm font-bold uppercase tracking-widest hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isSubmitting ? 'Submitting...' : 'Submit Custom Request'}
        </button>
      </form>
    </div>
  );
}
