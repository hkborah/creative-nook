import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useState } from 'react';
import { X, Check } from 'lucide-react';
import { api } from '../lib/api';
import type { UserProfile } from '../lib/types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  getToken: () => Promise<string | null>;
  userEmail: string;
  userName: string;
  userRole: string;
}

/** Buyer profile modal: name and shipping address book. */
export default function ProfileModal({
  isOpen,
  onClose,
  getToken,
  userEmail,
  userName,
  userRole,
}: ProfileModalProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [form, setForm] = useState({
    name: '',
    shippingName: '',
    shippingPhone: '',
    shippingAddress: '',
    shippingCity: '',
    shippingState: '',
    shippingPincode: '',
    shippingLandmark: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const data = await api.get<{ user: UserProfile }>('/api/me', token);
        if (cancelled) return;
        setProfile(data.user);
        setForm({
          name: data.user.name ?? userName ?? '',
          shippingName: data.user.shippingName ?? data.user.name ?? userName ?? '',
          shippingPhone: data.user.shippingPhone ?? '',
          shippingAddress: data.user.shippingAddress ?? '',
          shippingCity: data.user.shippingCity ?? '',
          shippingState: data.user.shippingState ?? '',
          shippingPincode: data.user.shippingPincode ?? '',
          shippingLandmark: data.user.shippingLandmark ?? '',
        });
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      const token = await getToken();
      await api.post('/api/me/profile', form, token);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-lg relative p-8 shadow-2xl animate-fade-in rounded-sm max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text transition-colors"
        >
          <X size={20} />
        </button>

        <h2 className="font-display text-3xl mb-1">Profile</h2>
        <p className="text-xs opacity-70 mb-8">
          {userEmail} ·{' '}
          {userRole === 'seller'
            ? 'Seller Studio'
            : userRole === 'admin'
              ? 'Administrator'
              : 'Collector'}
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Display Name
            </label>
            <input
              value={form.name}
              onChange={set('name')}
              className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
            />
          </div>

          <h3 className="font-sans font-semibold text-sm uppercase tracking-widest pt-4 border-t border-theme-border">
            Default Shipping Address
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                Full Name
              </label>
              <input
                value={form.shippingName}
                onChange={set('shippingName')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                Phone
              </label>
              <input
                value={form.shippingPhone}
                onChange={set('shippingPhone')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
              Street Address
            </label>
            <input
              value={form.shippingAddress}
              onChange={set('shippingAddress')}
              className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">City</label>
              <input
                value={form.shippingCity}
                onChange={set('shippingCity')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                State
              </label>
              <input
                value={form.shippingState}
                onChange={set('shippingState')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                PIN Code
              </label>
              <input
                value={form.shippingPincode}
                onChange={set('shippingPincode')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                Landmark
              </label>
              <input
                value={form.shippingLandmark}
                onChange={set('shippingLandmark')}
                className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
          {saved && (
            <p className="text-center text-xs text-green-500 flex items-center justify-center gap-1 animate-fade-in">
              <Check size={12} /> Profile saved
            </p>
          )}
        </form>

        {profile?.role === 'buyer' && (
          <p className="text-[11px] opacity-50 mt-6 text-center leading-relaxed">
            Want to sell your art? Use the "Sell with us" button in the header to open your studio.
          </p>
        )}
      </div>
    </div>
  );
}
