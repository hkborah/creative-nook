/**
 * Certificate of Authenticity PDF renderer (pdf-lib, Workers-compatible).
 *
 * The certificate is strictly artist-issued: no marketplace logo, seal,
 * countersignature, badge, QR code or "verified" mark is drawn. Creative Nook
 * (Jnaanavis Consultancy Private Limited) appears only inside the Section 5
 * sales-intermediary statement. PAN, GSTIN, bank and other KYC details are
 * never part of the snapshot or the rendered document.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export interface CoaSnapshot {
  certificateRef: string;
  artistReference: string | null;
  issuedAt: string;
  // Artist (issuer)
  artistName: string;
  artistPublicId: string;
  artistAddress: string;
  artistEmail: string;
  artistPhone: string;
  artistPlace: string;
  // Sale
  saleReference: string | null;
  saleDate: string | null;
  // Artwork
  artworkTitle: string;
  creationDate: string;
  mediumSupport: string;
  dimensions: string;
  signatureInscriptions: string;
  edition: string;
  primaryImageKey: string | null;
  versoImageKey: string | null;
  // Provenance section
  provenance: string;
  exhibitionHistory: string;
  publicationReferences: string;
}

export interface CoaImages {
  primary?: Uint8Array;
  verso?: Uint8Array;
}

const PAGE_WIDTH = 595.28; // A4 portrait (pt)
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Format a date as "DD Month YYYY" (UTC), tolerating SQLite/ISO inputs. */
export function formatCoaDate(value: string | null | undefined): string {
  if (!value) return '—';
  const raw = value.trim();
  if (!raw) return '—';
  let date: Date | null = null;
  const stamp = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw);
  if (stamp) {
    date = new Date(
      Date.UTC(
        Number(stamp[1]),
        Number(stamp[2]) - 1,
        Number(stamp[3]),
        Number(stamp[4]),
        Number(stamp[5]),
        Number(stamp[6]),
      ),
    );
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    date = new Date(Date.UTC(y, m - 1, d));
  } else {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date || Number.isNaN(date.getTime())) return raw;
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** Reduce text to characters the PDF standard fonts (WinAnsi) can encode. */
function pdfSafe(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00A0/g, ' ')
    .replace(/\t/g, '  ')
    .replace(/[^\x20-\x7E\n]/g, '?');
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const rawLine of pdfSafe(text).split('\n')) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      let chunk = '';
      for (const ch of word) {
        const next = chunk + ch;
        if (font.widthOfTextAtSize(next, size) > maxWidth && chunk) {
          out.push(chunk);
          chunk = ch;
        } else {
          chunk = next;
        }
      }
      line = chunk;
    }
    if (line) out.push(line);
  }
  return out;
}

function magicType(bytes: Uint8Array): 'jpg' | 'png' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'jpg';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  return null;
}

/**
 * Render the full Certificate of Authenticity PDF for a frozen snapshot.
 * Inputs: snapshot (all printed fields) and optional image bytes (JPEG/PNG).
 * Output: PDF bytes. Side effects: none (pure rendering).
 */
export async function buildCoaPdf(snapshot: CoaSnapshot, images: CoaImages): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Certificate of Authenticity - ${pdfSafe(snapshot.artworkTitle)}`);
  doc.setAuthor(pdfSafe(snapshot.artistName));
  doc.setSubject('Artist-issued Certificate of Authenticity');
  doc.setCreator('Creative Nook');

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.08, 0.08);
  const muted = rgb(0.38, 0.38, 0.38);

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;
  const bottomLimit = MARGIN + 30;

  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };
  const ensure = (needed: number) => {
    if (y - needed < bottomLimit) newPage();
  };

  const paragraph = (
    text: string,
    opts: {
      font?: PDFFont;
      size?: number;
      x?: number;
      width?: number;
      after?: number;
      color?: ReturnType<typeof rgb>;
    } = {},
  ) => {
    const f = opts.font ?? font;
    const size = opts.size ?? 10;
    const x = opts.x ?? MARGIN;
    const width = opts.width ?? CONTENT_WIDTH - (x - MARGIN);
    const lineHeight = size * 1.35;
    for (const line of wrapText(text, f, size, width)) {
      ensure(lineHeight);
      page.drawText(line, { x, y: y - size, size, font: f, color: opts.color ?? ink });
      y -= lineHeight;
    }
    y -= opts.after ?? 4;
  };

  const heading = (text: string) => {
    ensure(30);
    y -= 10;
    paragraph(text, { font: bold, size: 11.5, after: 6 });
  };

  const table = (rows: Array<[string, string]>) => {
    const col1 = 150;
    const gap = 12;
    const col2 = CONTENT_WIDTH - col1 - gap;
    const labelSize = 8.5;
    const valueSize = 9.5;
    const lineHeight = valueSize * 1.35;

    ensure(18);
    page.drawText('Field', {
      x: MARGIN,
      y: y - labelSize,
      size: labelSize,
      font: bold,
      color: muted,
    });
    page.drawText('Detail', {
      x: MARGIN + col1 + gap,
      y: y - labelSize,
      size: labelSize,
      font: bold,
      color: muted,
    });
    y -= 14;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: MARGIN + CONTENT_WIDTH, y },
      thickness: 0.6,
      color: rgb(0.8, 0.8, 0.8),
    });
    y -= 4;

    for (const [label, detail] of rows) {
      const labelLines = wrapText(label, bold, labelSize, col1);
      const detailLines = wrapText(detail, font, valueSize, col2);
      const maxLines = Math.max(labelLines.length, detailLines.length, 1);
      for (let i = 0; i < maxLines; i += 1) {
        ensure(lineHeight);
        if (labelLines[i]) {
          page.drawText(labelLines[i], {
            x: MARGIN,
            y: y - labelSize,
            size: labelSize,
            font: bold,
            color: ink,
          });
        }
        if (detailLines[i]) {
          page.drawText(detailLines[i], {
            x: MARGIN + col1 + gap,
            y: y - valueSize,
            size: valueSize,
            font,
            color: ink,
          });
        }
        y -= lineHeight;
      }
      ensure(6);
      page.drawLine({
        start: { x: MARGIN, y },
        end: { x: MARGIN + CONTENT_WIDTH, y },
        thickness: 0.3,
        color: rgb(0.9, 0.9, 0.9),
      });
      y -= 6;
    }
    y -= 4;
  };

  const drawImage = async (bytes: Uint8Array | undefined, caption: string): Promise<boolean> => {
    if (!bytes || !bytes.length) return false;
    const kind = magicType(bytes);
    if (!kind) {
      paragraph('[Image could not be embedded - JPEG or PNG is required.]', {
        size: 8.5,
        color: muted,
        after: 6,
      });
      return false;
    }
    let image;
    try {
      image = kind === 'jpg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    } catch {
      paragraph('[Image could not be embedded.]', { size: 8.5, color: muted, after: 6 });
      return false;
    }
    const maxW = CONTENT_WIDTH;
    const maxH = 300;
    const scale = Math.min(maxW / image.width, maxH / image.height, 1);
    const width = Math.max(1, image.width * scale);
    const height = Math.max(1, image.height * scale);
    ensure(height + 30);
    page.drawImage(image, {
      x: MARGIN + (CONTENT_WIDTH - width) / 2,
      y: y - height,
      width,
      height,
    });
    y -= height + 4;
    ensure(14);
    const safeCaption = pdfSafe(caption);
    const captionWidth = font.widthOfTextAtSize(safeCaption, 8.5);
    page.drawText(safeCaption, {
      x: MARGIN + Math.max(0, (CONTENT_WIDTH - captionWidth) / 2),
      y: y - 8.5,
      size: 8.5,
      font,
      color: muted,
    });
    y -= 22;
    return true;
  };

  /* ---------- Title ---------- */
  const title = 'CERTIFICATE OF AUTHENTICITY';
  const titleSize = 18;
  const titleWidth = bold.widthOfTextAtSize(title, titleSize);
  page.drawText(title, {
    x: (PAGE_WIDTH - titleWidth) / 2,
    y: y - titleSize,
    size: titleSize,
    font: bold,
    color: ink,
  });
  y -= titleSize + 18;

  /* ---------- Header table ---------- */
  table([
    ['Issuer', snapshot.artistName],
    ['Artist unique ID', snapshot.artistPublicId],
    [
      'Artist contact details',
      `Address: ${snapshot.artistAddress}; Email: ${snapshot.artistEmail}; Telephone: ${snapshot.artistPhone}`,
    ],
    ['Artist certificate reference no.', snapshot.artistReference ?? '—'],
    ['Sales intermediary transaction reference', snapshot.saleReference ?? '—'],
    ['Date of sale', formatCoaDate(snapshot.saleDate)],
    ['Date of issue', formatCoaDate(snapshot.issuedAt)],
  ]);

  /* ---------- 1. Artwork identification ---------- */
  heading('1. Artwork identification');
  table([
    ['Artist', snapshot.artistName],
    ['Title of work', snapshot.artworkTitle],
    ['Date of creation', snapshot.creationDate],
    ['Medium and support', snapshot.mediumSupport],
    ['Dimensions', snapshot.dimensions],
    ['Signature and inscriptions', snapshot.signatureInscriptions],
    ['Edition / uniqueness', snapshot.edition],
  ]);

  /* ---------- 2. Image of the artwork ---------- */
  heading('2. Image of the artwork');
  const drawnPrimary = await drawImage(
    images.primary,
    'Obverse - the artwork being certified (full work and visible signature)',
  );
  const drawnVerso = await drawImage(
    images.verso,
    'Reverse (verso) - signature / inscriptions where available',
  );
  if (!drawnPrimary && !drawnVerso) {
    paragraph('[No artwork image is recorded for this certificate.]', {
      size: 9,
      color: muted,
      after: 8,
    });
  }

  /* ---------- 3. Artist's statement of authenticity ---------- */
  heading("3. Artist's statement of authenticity");
  paragraph(
    `I, ${snapshot.artistName}, unique artist ID ${snapshot.artistPublicId}, certify that the work described above is an original painting created by my own hand.`,
    { after: 8 },
  );
  paragraph(
    'The work is not a copy, reproduction, print, or unauthorised edition. It was painted by me, and the description in this certificate is accurate to the best of my knowledge and belief.',
    { after: 8 },
  );
  paragraph(
    'This certificate is issued by me as the artist and is provided with the artwork at the time of sale.',
    { after: 10 },
  );

  /* ---------- 4. Provenance and history ---------- */
  heading('4. Provenance and history');
  table([
    ['Provenance', snapshot.provenance],
    ['Exhibition history', snapshot.exhibitionHistory],
    ['Publication / catalogue raisonne', snapshot.publicationReferences],
  ]);

  /* ---------- 5. Sales intermediary statement ---------- */
  heading('5. Sales intermediary statement');
  paragraph(
    "This work was sold through Creative Nook (Jnaanavis Consultancy Private Limited) as a sales intermediary. Creative Nook is neither the legal owner nor the creator of this artwork, and has not been authorised by me to give, and does not give under this certificate, any warranty or guarantee of authenticity in respect of the work. The artist's copyright and moral rights in the work remain with the artist, and this certificate is my own statement, issued and signed by me as the artist.",
    { after: 8 },
  );
  paragraph(
    'The sale of the physical artwork does not transfer copyright in the work, which remains with the artist unless separately assigned in writing.',
    { after: 10 },
  );

  /* ---------- 6. Artist's signature ---------- */
  heading("6. Artist's signature");
  ensure(100);
  paragraph('Signed by hand by the artist: ______________________________', { after: 36 });
  paragraph(`Artist full legal name: ${snapshot.artistName}`, { after: 8 });
  paragraph(`Date: ${formatCoaDate(snapshot.issuedAt)}`, { after: 8 });
  paragraph(`Place: ${snapshot.artistPlace}`, { after: 18 });

  ensure(20);
  const endText = 'end of CoA.';
  const endWidth = font.widthOfTextAtSize(endText, 8.5);
  page.drawText(endText, {
    x: (PAGE_WIDTH - endWidth) / 2,
    y: y - 8.5,
    size: 8.5,
    font,
    color: muted,
  });

  return doc.save();
}
