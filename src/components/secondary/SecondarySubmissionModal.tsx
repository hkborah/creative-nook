import { useRef, useState } from 'react';
import { AlertCircle, Check, ImagePlus, Loader2, X } from 'lucide-react';
import { useModalA11y } from '../../lib/use-modal-a11y';
import { logger } from '../../lib/logger';
import {
  secondaryApi,
  uploadSecondaryImage,
  type SecondarySubmissionBody,
} from '../../lib/secondary';
import { focusRing } from './utils';

interface SecondarySubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  getToken: () => Promise<string | null>;
  onSubmitted: () => void;
}

const inputCls =
  'w-full bg-theme-card border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors';
const labelCls = 'block text-xs uppercase tracking-wider mb-2 opacity-70';

/** "Send it in" - consignment submission form with photo uploads. */
export default function SecondarySubmissionModal({
  isOpen,
  onClose,
  getToken,
  onSubmitted,
}: SecondarySubmissionModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  const fileRef = useRef<HTMLInputElement>(null);

  const [artistName, setArtistName] = useState('');
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [medium, setMedium] = useState('');
  const [dimensionsText, setDimensionsText] = useState('');
  const [description, setDescription] = useState('');
  const [provenanceSummary, setProvenanceSummary] = useState('');
  const [images, setImages] = useState<Array<{ key: string; url: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!isOpen) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, 12 - images.length);
    if (list.length === 0) {
      setError('You can attach up to 12 photographs.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Please log in again to upload photographs.');
      const uploaded: Array<{ key: string; url: string }> = [];
      for (const file of list) {
        if (!file.type.startsWith('image/')) {
          throw new Error(`"${file.name}" is not an image.`);
        }
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`"${file.name}" is larger than 10 MB.`);
        }
        uploaded.push(await uploadSecondaryImage(file, token));
      }
      setImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Please log in again to submit.');
      const body: SecondarySubmissionBody = {
        artistName: artistName.trim(),
        title: title.trim(),
        year: year.trim() || undefined,
        medium: medium.trim() || undefined,
        dimensionsText: dimensionsText.trim() || undefined,
        description: description.trim() || undefined,
        provenanceSummary: provenanceSummary.trim() || undefined,
        images: images.length ? images.map((img) => img.key) : undefined,
      };
      await secondaryApi.createSubmission(body, token);
      setDone(true);
      onSubmitted();
    } catch (err) {
      logger.error('Secondary submission failed', err);
      setError(err instanceof Error ? err.message : 'Could not send your submission.');
    } finally {
      setSubmitting(false);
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
      <div className="bg-theme-card border border-theme-border w-full max-w-xl relative p-6 sm:p-8 shadow-2xl rounded-sm animate-fade-in max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text"
        >
          <X size={20} />
        </button>

        <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-2">
          Send it in
        </p>
        <h2 className="font-display text-2xl sm:text-3xl mb-2 pr-8">Tell us about the work</h2>
        <p className="text-sm opacity-70 leading-relaxed mb-6">
          Photographs, dimensions and whatever you know of its history. The Panel replies within two
          working days.
        </p>

        {done ? (
          <div className="text-center py-10">
            <Check size={28} className="text-green-600 mx-auto mb-4" aria-hidden="true" />
            <h3 className="font-display text-2xl mb-2">Received.</h3>
            <p className="text-sm opacity-70 leading-relaxed mb-8 max-w-sm mx-auto">
              Your submission is with the Panel. If it is a fit, the Panel will value it, document
              it and bring it to the room - we will be in touch within two working days.
            </p>
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-2 bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sec-artist" className={labelCls}>
                  Artist *
                </label>
                <input
                  id="sec-artist"
                  required
                  minLength={2}
                  maxLength={120}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  className={inputCls}
                  placeholder="Prabhakar Barwe"
                />
              </div>
              <div>
                <label htmlFor="sec-title" className={labelCls}>
                  Title *
                </label>
                <input
                  id="sec-title"
                  required
                  minLength={2}
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                  placeholder="The Cloud Series"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="sec-year" className={labelCls}>
                  Year
                </label>
                <input
                  id="sec-year"
                  maxLength={12}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className={inputCls}
                  placeholder="1994"
                />
              </div>
              <div>
                <label htmlFor="sec-medium" className={labelCls}>
                  Medium
                </label>
                <input
                  id="sec-medium"
                  maxLength={120}
                  value={medium}
                  onChange={(e) => setMedium(e.target.value)}
                  className={inputCls}
                  placeholder="Oil on canvas"
                />
              </div>
              <div>
                <label htmlFor="sec-dims" className={labelCls}>
                  Dimensions
                </label>
                <input
                  id="sec-dims"
                  maxLength={160}
                  value={dimensionsText}
                  onChange={(e) => setDimensionsText(e.target.value)}
                  className={inputCls}
                  placeholder="36 × 45 in"
                />
              </div>
            </div>
            <div>
              <label htmlFor="sec-desc" className={labelCls}>
                About the work
              </label>
              <textarea
                id="sec-desc"
                maxLength={3000}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputCls}
                placeholder="What is the work, and why is it ready for its second act?"
              />
            </div>
            <div>
              <label htmlFor="sec-prov" className={labelCls}>
                Provenance &amp; paperwork
              </label>
              <textarea
                id="sec-prov"
                maxLength={2000}
                rows={2}
                value={provenanceSummary}
                onChange={(e) => setProvenanceSummary(e.target.value)}
                className={inputCls}
                placeholder="Where it came from, exhibitions, certificates or catalogues - gaps are fine."
              />
            </div>
            <div>
              <span className={labelCls}>Photographs (up to 12)</span>
              <div className="flex flex-wrap gap-2 mb-3">
                {images.map((img) => (
                  <div key={img.key} className="relative h-16 w-16 border border-theme-border">
                    <img
                      src={img.url}
                      alt="Attached photograph"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove photograph"
                      onClick={() => setImages((prev) => prev.filter((u) => u.key !== img.key))}
                      className="absolute -top-1.5 -right-1.5 bg-theme-text text-theme-bg rounded-full p-0.5"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                multiple
                onChange={(e) => void handleFiles(e.target.files)}
                className="hidden"
                id="sec-files"
              />
              <label
                htmlFor="sec-files"
                className={`inline-flex items-center gap-2 border border-theme-border px-4 py-2.5 text-xs uppercase tracking-[0.14em] font-semibold cursor-pointer hover:border-theme-text transition-colors ${focusRing}`}
              >
                <ImagePlus size={14} aria-hidden="true" />
                {uploading ? 'Uploading…' : 'Add photographs'}
              </label>
            </div>

            {error ? (
              <p className="flex items-start gap-1.5 text-xs text-red-600">
                <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting || uploading}
              className="w-full inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 disabled:opacity-50 transition-opacity"
            >
              {submitting ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : null}
              {submitting ? 'Sending…' : 'Send to the Panel'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
