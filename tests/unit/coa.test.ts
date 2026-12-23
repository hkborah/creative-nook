import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildCoaPdf, formatCoaDate, type CoaSnapshot } from '../../worker/src/services/coa-pdf';

const snapshot: CoaSnapshot = {
  certificateRef: 'CN-COA-2026-TESTCODE',
  artistReference: 'ACR-2026-001',
  issuedAt: '2026-12-23T10:00:00.000Z',
  artistName: 'Asha Example',
  artistPublicId: 'CN-ART-ABCDEF1234',
  artistAddress: '12 Studio Lane, Guwahati, Assam, 781001',
  artistEmail: 'asha@example.com',
  artistPhone: '+91 98765 43210',
  artistPlace: 'Guwahati, India',
  saleReference: 'CN-ORD-TEST',
  saleDate: '2026-12-22 15:30:00',
  artworkTitle: 'Monsoon Interlude',
  creationDate: '2024',
  mediumSupport: 'Oil on Canvas / Linen; support: Stretched Linen',
  dimensions: 'Unframed: 36 x 24 in (91.4 x 61 cm); Framed: Not applicable',
  signatureInscriptions: 'Signed front bottom right',
  edition: 'Unique original painting - not a print, reproduction, or multiple.',
  primaryImageKey: null,
  versoImageKey: null,
  provenance: 'Created directly by the artist.',
  exhibitionHistory: 'Not recorded',
  publicationReferences: 'Not recorded',
};

describe('Certificate of Authenticity PDF', () => {
  it('formats SQLite and ISO dates as DD Month YYYY', () => {
    expect(formatCoaDate('2026-12-22 15:30:00')).toBe('22 December 2026');
    expect(formatCoaDate('2026-01-05T00:00:00.000Z')).toBe('05 January 2026');
    expect(formatCoaDate(null)).toBe('—');
  });

  it('builds a parseable PDF with the expected title', async () => {
    const bytes = await buildCoaPdf(snapshot, {});
    expect(Buffer.from(bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toContain('Certificate of Authenticity');
  });

  it('embeds a PNG artwork image and handles non-WinAnsi characters', async () => {
    const png = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
      ),
    );
    const bytes = await buildCoaPdf(
      { ...snapshot, artworkTitle: "Monsoon \u2014 'Interlude' \u20B912,000" },
      { primary: png },
    );
    expect(Buffer.from(bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });
});
