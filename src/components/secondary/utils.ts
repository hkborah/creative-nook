import { useEffect, useState } from 'react';
import { formatPaise } from '../../../shared/pricing';
import type { SecondaryLot, SecondaryLotArtwork } from './types';

export function formatPct(bps: number): string {
  const pct = bps / 100;
  return `${pct.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

function parseDateTime(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = value.includes(' ') ? value.replace(' ', 'T') : value;
  return new Date(hasZone || normalized.includes('T') ? normalized : `${normalized}T00:00:00Z`);
}

export function estimateLabel(lot: SecondaryLot): string {
  const { estimateLowPaise: low, estimateHighPaise: high } = lot;
  if (low != null && high != null) return `${formatPaise(low)} – ${formatPaise(high)}`;
  if (low != null) return `From ${formatPaise(low)}`;
  if (high != null) return `Up to ${formatPaise(high)}`;
  return 'On request';
}

export function mediumLine(artwork: SecondaryLotArtwork): string {
  const bits = [artwork.medium];
  const dims = artwork.dimensionsText?.trim();
  if (dims) bits.push(dims);
  return bits.join(' · ');
}

export function useCountdown(closesAt: string | null): string {
  const [label, setLabel] = useState(() => countdownLabel(closesAt));
  useEffect(() => {
    const tick = () => setLabel(countdownLabel(closesAt));
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [closesAt]);
  return label;
}

function countdownLabel(closesAt: string | null): string {
  if (!closesAt) return 'Closing date to be announced';
  const end = parseDateTime(closesAt);
  if (Number.isNaN(end.getTime())) return 'Closing date to be announced';
  const diff = end.getTime() - Date.now();
  if (diff <= 0) return 'Auction closed';
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `Closes in ${days}d ${hours}h`;
  if (hours > 0) return `Closes in ${hours}h ${minutes}m`;
  return `Closes in ${minutes}m`;
}

export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-accent';

/** True when the lot's close time has passed (bidding disabled server-side). */
export function lotTimePassed(closesAt: string | null): boolean {
  if (!closesAt) return false;
  const time = parseDateTime(closesAt).getTime();
  return Number.isNaN(time) ? false : Date.now() > time;
}

/** Human-friendly timestamp for bid history and ledger entries. */
export function formatEventDate(value: string): string {
  const date = parseDateTime(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
