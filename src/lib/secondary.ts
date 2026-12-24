/**
 * Secondary Exchange API client - thin wrappers over the shared envelope client.
 */
import { api } from './api';
import type {
  SecondaryBidHistoryItem,
  SecondaryBidPlaced,
  SecondaryCheckout,
  SecondaryLedgerEvent,
  SecondaryLot,
  SecondaryMyBid,
  SecondaryOrderRow,
  SecondarySubmission,
  SecondaryVerifyResult,
} from '../components/secondary/types';

export interface SecondarySubmissionBody {
  artistName: string;
  title: string;
  year?: string;
  medium?: string;
  dimensionsText?: string;
  description?: string;
  provenanceSummary?: string;
  images?: string[];
}

export const secondaryApi = {
  listLots: () => api.get<{ lots: SecondaryLot[] }>('/api/secondary/lots'),
  lot: (id: number) => api.get<{ lot: SecondaryLot }>(`/api/secondary/lots/${id}`),
  bidHistory: (id: number) =>
    api.get<{ bids: SecondaryBidHistoryItem[] }>(`/api/secondary/lots/${id}/bids`),
  ledger: (id: number) =>
    api.get<{ events: SecondaryLedgerEvent[] }>(`/api/secondary/lots/${id}/ledger`),
  placeBid: (id: number, amountPaise: number, token: string | null) =>
    api.post<SecondaryBidPlaced>(`/api/secondary/lots/${id}/bids`, { amountPaise }, token),
  myBids: (token: string | null) =>
    api.get<{ bids: SecondaryMyBid[] }>('/api/secondary/me/bids', token),
  mySubmissions: (token: string | null) =>
    api.get<{ submissions: SecondarySubmission[] }>('/api/secondary/submissions/mine', token),
  myOrders: (token: string | null) =>
    api.get<{ orders: SecondaryOrderRow[] }>('/api/secondary/orders', token),
  createSubmission: (body: SecondarySubmissionBody, token: string | null) =>
    api.post<{ submission: SecondarySubmission }>('/api/secondary/submissions', body, token),
  checkout: (lotId: number, token: string | null) =>
    api.post<SecondaryCheckout>(`/api/secondary/lots/${lotId}/checkout`, {}, token),
  verify: (
    orderId: number,
    body: { razorpayPaymentId?: string; razorpaySignature?: string },
    token: string | null,
  ) => api.post<SecondaryVerifyResult>(`/api/secondary/orders/${orderId}/verify`, body, token),
};

/** Upload a submission photo to R2 (any signed-in user). Returns the private key + time-limited URL. */
export async function uploadSecondaryImage(
  file: File,
  token: string,
): Promise<{ key: string; url: string }> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
  const res = await fetch(`${base}/api/secondary/uploads`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-content-type': file.type || 'image/jpeg',
      'x-filename': file.name,
    },
    body: file,
  });
  const payload = (await res.json()) as {
    data?: { key?: string; url?: string };
    error?: { message?: string } | string;
  };
  if (!res.ok || !payload.data?.key || !payload.data?.url) {
    const message =
      typeof payload.error === 'string'
        ? payload.error
        : (payload.error?.message ?? 'Upload failed');
    throw new Error(message);
  }
  return { key: payload.data.key, url: payload.data.url };
}
