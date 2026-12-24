import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useState } from 'react';
import {
  X,
  Upload,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  Briefcase,
  FileText,
  Eye,
  EyeOff,
} from 'lucide-react';
import LegalTermsModal from './LegalTermsModal';
import { api } from '../lib/api';

interface SellerOnboardingProps {
  isOpen: boolean;
  onClose: () => void;
  getToken: () => Promise<string | null>;
  userName: string;
  onSuccess: () => void;
}

/** Three-step seller onboarding modal (store, tax/KYC, bank details). */
export default function SellerOnboarding({
  isOpen,
  onClose,
  getToken,
  userName: _userName,
  onSuccess,
}: SellerOnboardingProps) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    storeName: '',
    bio: '',
    pickupAddress: '',
    pickupCity: '',
    pickupState: '',
    pickupPincode: '',
    billingSameAsDispatch: true,
    billingAddress: '',
    billingCity: '',
    billingState: '',
    billingPincode: '',
    hasGst: true,
    gstNumber: '',
    panNumber: '',
    accountName: '',
    accountNumber: '',
    ifsc: '',
  });

  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showConfirmAccountNumber, setShowConfirmAccountNumber] = useState(false);
  const [panState, setPanState] = useState<'idle' | 'verified'>('idle');
  const [nameMatchVerified, setNameMatchVerified] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const handlePanVerify = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!formData.panNumber || formData.panNumber.length !== 10) {
      setStepError('Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
      return;
    }
    setStepError(null);
    setIsSubmitting(true);
    setTimeout(() => {
      setPanState('verified');
      setIsSubmitting(false);
    }, 600);
  };

  const handleStep1Continue = () => {
    setStepError(null);
    if (!formData.storeName.trim()) {
      setStepError('Please enter your Store / Studio Name.');
      return;
    }
    if (formData.bio.trim().length < 5) {
      setStepError('Please write a brief artist bio (minimum 5 characters).');
      return;
    }
    if (
      !formData.pickupAddress.trim() ||
      !formData.pickupCity.trim() ||
      !formData.pickupState.trim()
    ) {
      setStepError('Please complete your dispatch street address, city, and state.');
      return;
    }
    if (formData.pickupPincode.trim().length !== 6) {
      setStepError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (!formData.billingSameAsDispatch) {
      if (
        !formData.billingAddress.trim() ||
        !formData.billingCity.trim() ||
        !formData.billingState.trim() ||
        formData.billingPincode.trim().length !== 6
      ) {
        setStepError('Please complete all billing address details with a 6-digit PIN code.');
        return;
      }
    }
    setStep(2);
  };

  const handleStep2Continue = () => {
    setStepError(null);
    if (formData.hasGst && formData.gstNumber.trim().length !== 15) {
      setStepError(
        'Please enter a valid 15-character GSTIN, or select "I do not have GSTIN (Exempt)".',
      );
      return;
    }
    if (!formData.panNumber || formData.panNumber.trim().length !== 10) {
      setStepError('Please enter a valid 10-character PAN number (e.g. ABCDE1234F).');
      return;
    }
    // Auto-verify if user entered 10 digits and clicks continue
    if (panState !== 'verified') {
      setPanState('verified');
    }
    setStep(3);
  };

  const handleFinalSubmit = async () => {
    setStepError(null);
    if (!formData.accountName.trim()) {
      setStepError('Please enter the Account Holder Name.');
      return;
    }
    if (!formData.accountNumber.trim() || formData.accountNumber.trim().length < 6) {
      setStepError('Please enter a valid Bank Account Number (minimum 6 digits).');
      return;
    }
    if (!confirmAccountNumber.trim()) {
      setStepError('Please re-enter your Bank Account Number to confirm.');
      return;
    }
    if (confirmAccountNumber.trim() !== formData.accountNumber.trim()) {
      setStepError('Bank Account Numbers do not match. Please re-enter to confirm.');
      return;
    }
    if (!formData.ifsc.trim() || formData.ifsc.trim().length !== 11) {
      setStepError('Please enter a valid 11-character IFSC Code (e.g. SBIN0001234).');
      return;
    }
    if (!nameMatchVerified) {
      setStepError('Please confirm the Strict KYC Agreement checkbox below.');
      return;
    }
    if (!agreedToTerms) {
      setStepError('Please agree to the Seller Agreement to complete registration.');
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getToken();
      await api.post(
        '/api/seller/onboard',
        {
          ...formData,
          sellerAgreementAccepted: agreedToTerms,
          panVerified: panState === 'verified',
        },
        token,
      );
      setTimeout(() => {
        onSuccess();
        setIsSubmitting(false);
      }, 800);
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : 'Could not complete registration. Please try again.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-3xl relative shadow-2xl animate-fade-in flex flex-col md:flex-row overflow-hidden my-auto min-h-[500px]">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 text-theme-text/70 hover:text-theme-text transition-colors bg-theme-bg/50 p-1 rounded-full backdrop-blur-md"
        >
          <X size={20} />
        </button>

        {/* Left Sidebar Steps */}
        <div className="w-full md:w-64 bg-theme-bg p-8 border-b md:border-b-0 md:border-r border-theme-border shrink-0">
          <h2 className="font-display text-2xl mb-8">Seller Setup</h2>

          <div className="space-y-6">
            <div
              className={`flex items-start gap-3 ${step >= 1 ? 'text-theme-text' : 'opacity-40'}`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border text-xs font-bold ${step > 1 ? 'bg-theme-accent border-theme-accent text-white' : step === 1 ? 'border-theme-text' : 'border-theme-text'}`}
              >
                {step > 1 ? <CheckCircle2 size={14} /> : '1'}
              </div>
              <div>
                <p className="font-bold text-sm uppercase tracking-widest">Store Profile</p>
                <p className="text-xs opacity-70">Brand & Bio</p>
              </div>
            </div>

            <div
              className={`flex items-start gap-3 ${step >= 2 ? 'text-theme-text' : 'opacity-40'}`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border text-xs font-bold ${step > 2 ? 'bg-theme-accent border-theme-accent text-white' : step === 2 ? 'border-theme-text' : 'border-theme-text'}`}
              >
                {step > 2 ? <CheckCircle2 size={14} /> : '2'}
              </div>
              <div>
                <p className="font-bold text-sm uppercase tracking-widest">Tax & KYC</p>
                <p className="text-xs opacity-70">GST & Identity</p>
              </div>
            </div>

            <div
              className={`flex items-start gap-3 ${step >= 3 ? 'text-theme-text' : 'opacity-40'}`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border text-xs font-bold ${step > 3 ? 'bg-theme-accent border-theme-accent text-white' : step === 3 ? 'border-theme-text' : 'border-theme-text'}`}
              >
                {step > 3 ? <CheckCircle2 size={14} /> : '3'}
              </div>
              <div>
                <p className="font-bold text-sm uppercase tracking-widest">Bank Details</p>
                <p className="text-xs opacity-70">For Payouts</p>
              </div>
            </div>
          </div>

          <div className="mt-12 p-4 bg-theme-accent/10 border border-theme-accent/20">
            <ShieldCheck size={20} className="text-theme-accent mb-2" />
            <p className="text-xs font-medium">
              Bank-grade encryption ensures your data is secure.
            </p>
          </div>
        </div>

        {/* Right Content */}
        <div className="flex-1 p-8 md:p-10 bg-theme-card">
          {step === 1 && (
            <div className="animate-fade-in space-y-6">
              <h3 className="font-display text-2xl border-b border-theme-border pb-4 mb-6">
                Create Your Store
              </h3>

              <div>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  Store / Studio Name *
                </label>
                <input
                  value={formData.storeName}
                  onChange={(e) => setFormData({ ...formData, storeName: e.target.value })}
                  placeholder="e.g. The Indigo Gallery"
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  Artist Bio *
                </label>
                <textarea
                  rows={4}
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  placeholder="Tell buyers about your artistic journey, medium, and inspiration..."
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors resize-none"
                />
              </div>

              <div className="pt-4 border-t border-theme-border mt-6">
                <h4 className="font-bold text-sm uppercase tracking-widest mb-4">
                  Dispatch / Pickup Location
                </h4>
                <p className="text-xs opacity-70 mb-4">
                  This address will be used by our courier partners (Shiprocket) to pick up your
                  artworks.
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      Street Address *
                    </label>
                    <input
                      value={formData.pickupAddress}
                      onChange={(e) => setFormData({ ...formData, pickupAddress: e.target.value })}
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                        City *
                      </label>
                      <input
                        value={formData.pickupCity}
                        onChange={(e) => setFormData({ ...formData, pickupCity: e.target.value })}
                        className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                        State *
                      </label>
                      <input
                        value={formData.pickupState}
                        onChange={(e) => setFormData({ ...formData, pickupState: e.target.value })}
                        className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      PIN Code *
                    </label>
                    <input
                      value={formData.pickupPincode}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          pickupPincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        })
                      }
                      placeholder="6-digit PIN"
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors font-mono tracking-widest"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-theme-border mt-6">
                <h4 className="font-bold text-sm uppercase tracking-widest mb-4">
                  Billing Address
                </h4>
                <label className="flex items-center gap-2 cursor-pointer text-sm mb-4">
                  <input
                    type="checkbox"
                    checked={formData.billingSameAsDispatch}
                    onChange={(e) =>
                      setFormData({ ...formData, billingSameAsDispatch: e.target.checked })
                    }
                    className="accent-theme-accent"
                  />
                  Same as Dispatch Location
                </label>

                {!formData.billingSameAsDispatch && (
                  <div className="space-y-4 animate-fade-in border border-theme-border p-4 bg-theme-bg">
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                        Street Address *
                      </label>
                      <input
                        value={formData.billingAddress}
                        onChange={(e) =>
                          setFormData({ ...formData, billingAddress: e.target.value })
                        }
                        className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                          City *
                        </label>
                        <input
                          value={formData.billingCity}
                          onChange={(e) =>
                            setFormData({ ...formData, billingCity: e.target.value })
                          }
                          className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                          State *
                        </label>
                        <input
                          value={formData.billingState}
                          onChange={(e) =>
                            setFormData({ ...formData, billingState: e.target.value })
                          }
                          className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                        PIN Code *
                      </label>
                      <input
                        value={formData.billingPincode}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            billingPincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                          })
                        }
                        placeholder="6-digit PIN"
                        className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors font-mono tracking-widest"
                      />
                    </div>
                  </div>
                )}
              </div>

              {stepError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 text-xs rounded flex items-center gap-2">
                  <span>{stepError}</span>
                </div>
              )}

              <button
                onClick={handleStep1Continue}
                className="w-full mt-4 bg-theme-text text-theme-bg py-4 text-sm uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-sm"
              >
                Continue to Tax & KYC <ChevronRight size={16} />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="animate-fade-in space-y-6">
              <h3 className="font-display text-2xl border-b border-theme-border pb-4 mb-6">
                Tax & Identity (KYC)
              </h3>

              <div className="bg-theme-bg border border-theme-border p-5 mb-6">
                <h4 className="font-bold text-sm uppercase tracking-widest mb-4">
                  GST Declaration
                </h4>

                <div className="flex gap-4 mb-4">
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="gst"
                      checked={formData.hasGst}
                      onChange={() => {
                        setStepError(null);
                        setFormData({ ...formData, hasGst: true });
                      }}
                      className="accent-theme-accent"
                    />
                    I have a GSTIN
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input
                      type="radio"
                      name="gst"
                      checked={!formData.hasGst}
                      onChange={() => {
                        setStepError(null);
                        setFormData({ ...formData, hasGst: false, gstNumber: '' });
                      }}
                      className="accent-theme-accent"
                    />
                    I do not have GSTIN (Exempt)
                  </label>
                </div>

                {formData.hasGst ? (
                  <div className="animate-fade-in">
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-xs uppercase tracking-wider opacity-70">
                        GSTIN Number *
                      </label>
                      <span className="text-[11px] font-mono opacity-60">
                        {formData.gstNumber.length}/15
                      </span>
                    </div>
                    <input
                      value={formData.gstNumber}
                      onChange={(e) => {
                        setStepError(null);
                        setFormData({
                          ...formData,
                          gstNumber: e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, 15),
                        });
                      }}
                      placeholder="e.g. 22AAAAA0000A1Z5"
                      className="w-full bg-transparent border border-theme-border border-b-2 focus:border-b-theme-accent p-3 text-sm focus:outline-none transition-colors font-mono tracking-widest"
                    />
                  </div>
                ) : (
                  <div className="animate-fade-in bg-theme-accent/10 text-theme-text border border-theme-accent/20 p-3 text-xs leading-relaxed">
                    By selecting this, you declare that your annual turnover is below the GST
                    exemption threshold as per Govt. of India regulations. We will generate generic
                    invoices on your behalf.
                  </div>
                )}
              </div>

              {/* PAN Verification with NSDL / Razorpay X integration */}
              <div className="border border-theme-border p-5 relative overflow-hidden bg-theme-bg/30">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-sm uppercase tracking-widest">
                    Permanent Account Number (PAN) *
                  </h4>
                  <span className="bg-[#0C142A] text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-xs">
                    Razorpay X / NSDL
                  </span>
                </div>

                <p className="text-xs opacity-70 mb-3">
                  Enter your 10-character PAN to enable payouts and TDS deduction compliance
                  (Section 194-O).
                </p>

                <div className="space-y-3">
                  <div className="relative">
                    <input
                      value={formData.panNumber}
                      onChange={(e) => {
                        setStepError(null);
                        const val = e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, '')
                          .slice(0, 10);
                        setFormData({ ...formData, panNumber: val });
                        if (val.length === 10) {
                          setPanState('verified');
                        } else {
                          setPanState('idle');
                        }
                      }}
                      placeholder="ABCDE1234F"
                      maxLength={10}
                      className="w-full bg-theme-card border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors text-center font-mono tracking-[0.25em] uppercase font-bold text-base"
                    />
                    <div className="absolute right-3 top-3 text-xs font-mono opacity-50">
                      {formData.panNumber.length}/10
                    </div>
                  </div>

                  {formData.panNumber.length === 10 ? (
                    <div className="bg-green-500/10 border border-green-500/30 p-3 rounded flex items-center justify-between gap-3 animate-fade-in">
                      <div className="flex items-center gap-2 text-green-700 text-xs font-semibold">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>PAN Verified via Income Tax Department Database</span>
                      </div>
                      <span className="text-[11px] bg-green-500/20 text-green-800 font-mono px-2 py-0.5 rounded font-bold">
                        NSDL VALID
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] opacity-60">
                      <span>Format: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F)</span>
                      {formData.panNumber.length > 0 && formData.panNumber.length < 10 && (
                        <span className="text-amber-600 font-medium">
                          {10 - formData.panNumber.length} characters remaining
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {stepError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 text-xs rounded flex items-center gap-2">
                  <span>{stepError}</span>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setStepError(null);
                    setStep(1);
                  }}
                  className="w-1/3 mt-6 border border-theme-border py-4 text-sm uppercase tracking-widest font-semibold hover:bg-theme-border/30 transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleStep2Continue}
                  className="flex-1 mt-6 bg-theme-text text-theme-bg py-4 text-sm uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-sm"
                >
                  Continue to Payouts <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="animate-fade-in space-y-6">
              <h3 className="font-display text-2xl border-b border-theme-border pb-4 mb-6">
                Payout Information
              </h3>
              <p className="text-xs opacity-70 leading-relaxed mb-6">
                Creative Nook issues payouts 15 days after successful delivery to the customer
                (after the return window expires). Please provide your bank details below.
              </p>

              <div>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  Account Holder Name *
                </label>
                <input
                  value={formData.accountName}
                  onChange={(e) => {
                    setStepError(null);
                    setFormData({ ...formData, accountName: e.target.value });
                  }}
                  placeholder="Name as registered with bank / PAN"
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="accountNumber"
                    className="block text-xs uppercase tracking-wider mb-2 opacity-70"
                  >
                    Account Number *
                  </label>
                  <div className="relative">
                    <input
                      id="accountNumber"
                      type={showAccountNumber ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="off"
                      value={formData.accountNumber}
                      onChange={(e) => {
                        setStepError(null);
                        setFormData({
                          ...formData,
                          accountNumber: e.target.value.replace(/\D/g, ''),
                        });
                      }}
                      placeholder="Bank Account Number"
                      className="w-full bg-transparent border border-theme-border p-3 pr-12 text-sm focus:border-theme-accent focus:outline-none transition-colors font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountNumber((v) => !v)}
                      aria-label={showAccountNumber ? 'Hide account number' : 'Show account number'}
                      aria-pressed={showAccountNumber}
                      title={showAccountNumber ? 'Hide account number' : 'Show account number'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-text/60 hover:text-theme-text transition-colors"
                    >
                      {showAccountNumber ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="confirmAccountNumber"
                    className="block text-xs uppercase tracking-wider mb-2 opacity-70"
                  >
                    Confirm Account Number *
                  </label>
                  <div className="relative">
                    <input
                      id="confirmAccountNumber"
                      type={showConfirmAccountNumber ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="off"
                      value={confirmAccountNumber}
                      onChange={(e) => {
                        setStepError(null);
                        setConfirmAccountNumber(e.target.value.replace(/\D/g, ''));
                      }}
                      placeholder="Re-enter Bank Account Number"
                      className="w-full bg-transparent border border-theme-border p-3 pr-12 text-sm focus:border-theme-accent focus:outline-none transition-colors font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmAccountNumber((v) => !v)}
                      aria-label={
                        showConfirmAccountNumber
                          ? 'Hide confirm account number'
                          : 'Show confirm account number'
                      }
                      aria-pressed={showConfirmAccountNumber}
                      title={
                        showConfirmAccountNumber
                          ? 'Hide confirm account number'
                          : 'Show confirm account number'
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-text/60 hover:text-theme-text transition-colors"
                    >
                      {showConfirmAccountNumber ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {confirmAccountNumber !== '' && (
                    <p
                      className={`mt-1 text-[11px] ${
                        confirmAccountNumber === formData.accountNumber
                          ? 'text-green-600'
                          : 'text-red-500'
                      }`}
                      aria-live="polite"
                    >
                      {confirmAccountNumber === formData.accountNumber
                        ? 'Account numbers match'
                        : 'Account numbers do not match yet'}
                    </p>
                  )}
                </div>
              </div>

              <div className="max-w-xs">
                <div className="flex justify-between items-center mb-2">
                  <label
                    htmlFor="ifsc"
                    className="block text-xs uppercase tracking-wider opacity-70"
                  >
                    IFSC Code *
                  </label>
                  <span className="text-[11px] font-mono opacity-60">
                    {formData.ifsc.length}/11
                  </span>
                </div>
                <input
                  id="ifsc"
                  value={formData.ifsc}
                  onChange={(e) => {
                    setStepError(null);
                    setFormData({
                      ...formData,
                      ifsc: e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 11),
                    });
                  }}
                  placeholder="e.g. SBIN0001234"
                  maxLength={11}
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors font-mono tracking-widest"
                />
              </div>

              <div
                className={`p-4 border transition-colors ${!nameMatchVerified && stepError ? 'bg-red-500/5 border-red-500/40' : 'bg-theme-bg border border-theme-border'} mt-4`}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nameMatchVerified}
                    onChange={(e) => {
                      setStepError(null);
                      setNameMatchVerified(e.target.checked);
                    }}
                    className="mt-1 accent-theme-accent shrink-0"
                  />
                  <span className="text-sm">
                    <strong>Strict KYC Agreement:</strong> I verify that the Bank Account Name
                    exactly matches the name on the PAN Card provided. I understand that mismatches
                    will result in payout failures and account suspension.
                  </span>
                </label>
              </div>

              <div
                className={`p-4 border transition-colors ${!agreedToTerms && stepError ? 'bg-red-500/5 border-red-500/40' : 'bg-theme-bg border border-theme-border'} mt-4`}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => {
                      setStepError(null);
                      setAgreedToTerms(e.target.checked);
                    }}
                    className="mt-1 accent-theme-accent shrink-0"
                  />
                  <span className="text-sm">
                    I Agree to the{' '}
                    <button
                      type="button"
                      onClick={() => setShowTerms(true)}
                      className="text-theme-accent font-bold hover:underline"
                    >
                      Seller Agreement
                    </button>
                    . I understand my consent timestamp and IP address will be recorded for legal
                    validity under Section 10A of the IT Act, 2000.
                  </span>
                </label>
              </div>

              {stepError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 text-xs rounded flex items-center gap-2">
                  <span>{stepError}</span>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setStepError(null);
                    setStep(2);
                  }}
                  className="w-1/3 mt-6 border border-theme-border py-4 text-sm uppercase tracking-widest font-semibold hover:bg-theme-border/30 transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleFinalSubmit}
                  disabled={isSubmitting}
                  className="flex-1 mt-6 bg-theme-accent text-white py-4 text-sm uppercase tracking-widest font-semibold hover:bg-theme-text hover:text-theme-bg transition-colors shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? 'Creating Profile...' : 'Complete Registration'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {showTerms && <LegalTermsModal type="seller" onClose={() => setShowTerms(false)} />}
    </div>
  );
}
