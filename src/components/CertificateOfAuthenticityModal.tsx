import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useState } from 'react';
import { X, FileText, Download, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { Artwork } from '../lib/types';
import { api, ApiError } from '../lib/api';
import { logger } from '../lib/logger';

interface CertificateOfAuthenticityModalProps {
  isOpen: boolean;
  onClose: () => void;
  artwork: Artwork | null;
  getToken: () => Promise<string | null>;
}

interface CertificateMeta {
  artworkId: number;
  certificateRef: string;
  artistRef: string | null;
  issuedAt: string;
  orderId: number | null;
  saleReference: string | null;
  saleDate: string | null;
  downloadPath: string;
}

const inputCls =
  'w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors';
const labelCls = 'block text-xs uppercase tracking-wider mb-2 opacity-70';

/** Seller modal to generate (once) and download the artist-issued Certificate of Authenticity PDF. */
export default function CertificateOfAuthenticityModal({
  isOpen,
  onClose,
  artwork,
  getToken,
}: CertificateOfAuthenticityModalProps) {
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [certificate, setCertificate] = useState<CertificateMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [artistRef, setArtistRef] = useState('');
  const [provenance, setProvenance] = useState('');
  const [exhibitionHistory, setExhibitionHistory] = useState('');
  const [publicationReferences, setPublicationReferences] = useState('');

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || !artwork) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCertificate(null);
    setArtistRef('');
    setProvenance('');
    setExhibitionHistory('');
    setPublicationReferences('');
    (async () => {
      try {
        const token = await getToken();
        const data = await api.get<{ certificate: CertificateMeta }>(
          `/api/artworks/${artwork.id}/certificate`,
          token,
        );
        if (!cancelled) setCertificate(data.certificate);
      } catch (err) {
        // 404 (COA_NOT_FOUND) means no certificate yet — show the generation form.
        if (!cancelled && !(err instanceof ApiError && err.status === 404)) {
          setError(err instanceof Error ? err.message : 'Could not load the certificate status.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, artwork?.id]);

  if (!isOpen || !artwork) return null;

  const fetchPdf = async (target: CertificateMeta) => {
    const token = await getToken();
    const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
    const res = await fetch(`${base}/api/artworks/${target.artworkId}/certificate/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let message = `Download failed (${res.status})`;
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        if (body.error?.message) message = body.error.message;
      } catch {
        /* non-JSON error */
      }
      throw new Error(message);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Certificate-of-Authenticity-${target.certificateRef}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleDownload = async () => {
    if (!certificate) return;
    setDownloading(true);
    setError(null);
    try {
      await fetchPdf(certificate);
    } catch (err) {
      logger.error('CoA download failed', err);
      setError(err instanceof Error ? err.message : 'Could not download the certificate.');
    } finally {
      setDownloading(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const token = await getToken();
      const data = await api.post<{ certificate: CertificateMeta; created: boolean }>(
        `/api/artworks/${artwork.id}/certificate`,
        {
          artistRef: artistRef.trim() || undefined,
          provenance: provenance.trim() || undefined,
          exhibitionHistory: exhibitionHistory.trim() || undefined,
          publicationReferences: publicationReferences.trim() || undefined,
        },
        token,
      );
      setCertificate(data.certificate);
      await fetchPdf(data.certificate);
    } catch (err) {
      logger.error('CoA generation failed', err);
      setError(err instanceof Error ? err.message : 'Could not generate the certificate.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-lg relative p-8 shadow-2xl rounded-sm animate-fade-in max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text"
        >
          <X size={20} />
        </button>
        <div className="flex items-center gap-3 mb-2 pr-8">
          <FileText size={22} className="text-theme-accent shrink-0" />
          <h2 className="font-display text-2xl">Certificate of Authenticity</h2>
        </div>
        <p className="text-xs opacity-70 leading-relaxed mb-5">
          {artwork.title} — issued by you as the artist. Print it, sign it by hand and include it
          with the painting when dispatching.
        </p>

        {loading ? (
          <div className="flex items-center gap-2 text-sm opacity-70">
            <Loader2 size={16} className="animate-spin" /> Checking certificate…
          </div>
        ) : certificate ? (
          <div className="space-y-4">
            <div className="p-4 bg-theme-bg border border-theme-border space-y-1 text-sm">
              <p className="flex items-center gap-2 text-green-600 text-xs font-bold uppercase tracking-widest">
                <CheckCircle2 size={14} /> Certificate issued
              </p>
              <p className="font-mono text-sm break-all">{certificate.certificateRef}</p>
              <p className="text-xs opacity-70">
                Issued {certificate.issuedAt.slice(0, 10)} · Only one certificate is issued per
                painting. You can download the same certificate again anytime.
              </p>
              {certificate.artistRef && (
                <p className="text-xs opacity-70">Your reference: {certificate.artistRef}</p>
              )}
              {certificate.saleReference && (
                <p className="text-xs opacity-70">Order reference: {certificate.saleReference}</p>
              )}
            </div>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {downloading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              {downloading ? 'Preparing PDF…' : 'Download Certificate (PDF)'}
            </button>
            <p className="text-[11px] opacity-60 leading-relaxed">
              Sign by hand in the space provided. This is your statement as the artist; Creative
              Nook appears only as the sales intermediary in Section 5. No PAN, GSTIN or bank
              details are printed.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 bg-theme-bg border border-theme-border text-xs opacity-80 leading-relaxed">
              A single certificate will be generated for this painting using your artist name,
              contact details and the artwork record. Your artist unique ID and the certificate
              reference number are generated by Creative Nook.
            </div>
            <div>
              <label htmlFor="coa-artist-ref" className={labelCls}>
                Your certificate reference no. (optional)
              </label>
              <input
                id="coa-artist-ref"
                value={artistRef}
                onChange={(e) => {
                  setArtistRef(e.target.value);
                  setError(null);
                }}
                maxLength={100}
                placeholder="e.g. ACR-2026-001"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="coa-provenance" className={labelCls}>
                Provenance (optional)
              </label>
              <textarea
                id="coa-provenance"
                rows={2}
                value={provenance}
                onChange={(e) => {
                  setProvenance(e.target.value);
                  setError(null);
                }}
                maxLength={2000}
                placeholder="Chain of ownership, if known"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="coa-exhibition" className={labelCls}>
                Exhibition history (optional)
              </label>
              <textarea
                id="coa-exhibition"
                rows={2}
                value={exhibitionHistory}
                onChange={(e) => {
                  setExhibitionHistory(e.target.value);
                  setError(null);
                }}
                maxLength={2000}
                placeholder="Relevant exhibitions, if any"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="coa-publication" className={labelCls}>
                Publication / catalogue raisonné (optional)
              </label>
              <textarea
                id="coa-publication"
                rows={2}
                value={publicationReferences}
                onChange={(e) => {
                  setPublicationReferences(e.target.value);
                  setError(null);
                }}
                maxLength={2000}
                placeholder="Any references, if applicable"
                className={inputCls}
              />
            </div>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full bg-theme-accent text-white px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {generating && <Loader2 size={14} className="animate-spin" />}
              {generating ? 'Generating…' : 'Generate Certificate (PDF)'}
            </button>
            <p className="text-[11px] opacity-60 leading-relaxed">
              Only one certificate can be generated per painting. Generate it when the work is sold;
              print, hand-sign and include it with the painting at dispatch.
            </p>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 text-red-600 text-xs rounded flex items-start gap-2">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}
