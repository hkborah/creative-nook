import type { DB } from '../db/client';
import * as customRequestsRepo from '../data/repositories/custom-requests-repository';

export interface CustomRequestInput {
  requestId?: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  budget: string;
  description: string;
  image?: string | null;
}

/** Persist a custom art commission request for the authenticated user. */
export async function createCustomRequest(db: DB, userId: string, input: CustomRequestInput) {
  const requestId = input.requestId ?? `CN-${Date.now()}`;
  const request = await customRequestsRepo.insertCustomRequest(db, {
    requestId,
    userId,
    name: input.name,
    email: input.email,
    phone: input.phone,
    category: input.category,
    budget: input.budget,
    description: input.description,
    image: input.image ?? null,
  });
  return { request };
}
