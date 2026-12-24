import type { Env } from '../../db/client';
import { NotFoundError, ValidationError } from '../../core/errors';
import { initPanelDb } from '../db/client';
import * as panelRepo from '../data/repositories/panel-repository';

export interface PanelMemberInput {
  name: string;
  role: string;
  specialisation?: string;
  bio?: string;
  email?: string;
  phone?: string;
  city?: string;
  status?: string;
}

export interface InsurerInput {
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  policyPrefix?: string;
  status?: string;
}

/** Panel members live in their own registry database (SECONDARY_PANEL_DB). */
export async function listPanelMembers(env: Env) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  return { members: await panelRepo.listPanelMembers(db) };
}

export async function createPanelMember(env: Env, input: PanelMemberInput) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  const member = await panelRepo.insertPanelMember(db, {
    name: input.name,
    role: input.role,
    specialisation: input.specialisation ?? null,
    bio: input.bio ?? null,
    email: input.email ?? null,
    phone: input.phone ?? null,
    city: input.city ?? null,
    status: input.status ?? 'active',
  });
  if (!member)
    throw new ValidationError('Could not create the panel member', 'PANEL_CREATE_FAILED');
  return { member };
}

export async function updatePanelMember(env: Env, id: number, input: Partial<PanelMemberInput>) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  const existing = await panelRepo.findPanelMember(db, id);
  if (!existing) throw new NotFoundError('Panel member not found', 'PANEL_MEMBER_NOT_FOUND');
  const member = await panelRepo.updatePanelMember(db, id, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
    ...(input.specialisation !== undefined ? { specialisation: input.specialisation } : {}),
    ...(input.bio !== undefined ? { bio: input.bio } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.city !== undefined ? { city: input.city } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });
  if (!member) throw new NotFoundError('Panel member not found', 'PANEL_MEMBER_NOT_FOUND');
  return { member };
}

export async function listInsurers(env: Env) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  return { insurers: await panelRepo.listInsurers(db) };
}

export async function createInsurer(env: Env, input: InsurerInput) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  const insurer = await panelRepo.insertInsurer(db, {
    name: input.name,
    contactEmail: input.contactEmail ?? null,
    contactPhone: input.contactPhone ?? null,
    address: input.address ?? null,
    policyPrefix: input.policyPrefix ?? null,
    status: input.status ?? 'active',
  });
  if (!insurer) throw new ValidationError('Could not create the insurer', 'INSURER_CREATE_FAILED');
  return { insurer };
}

export async function updateInsurer(env: Env, id: number, input: Partial<InsurerInput>) {
  const db = initPanelDb(env.SECONDARY_PANEL_DB);
  const existing = await panelRepo.findInsurer(db, id);
  if (!existing) throw new NotFoundError('Insurer not found', 'INSURER_NOT_FOUND');
  const insurer = await panelRepo.updateInsurer(db, id, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
    ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.policyPrefix !== undefined ? { policyPrefix: input.policyPrefix } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });
  if (!insurer) throw new NotFoundError('Insurer not found', 'INSURER_NOT_FOUND');
  return { insurer };
}
