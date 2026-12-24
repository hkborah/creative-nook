/** Explicit column maps for the Panel registry database (SECONDARY_PANEL_DB). */
import { insurers, panelMembers } from '../db/panel-schema';

export const panelMemberColumns = {
  id: panelMembers.id,
  name: panelMembers.name,
  role: panelMembers.role,
  specialisation: panelMembers.specialisation,
  bio: panelMembers.bio,
  email: panelMembers.email,
  phone: panelMembers.phone,
  city: panelMembers.city,
  status: panelMembers.status,
  joinedAt: panelMembers.joinedAt,
  createdAt: panelMembers.createdAt,
  updatedAt: panelMembers.updatedAt,
};

export const insurerColumns = {
  id: insurers.id,
  name: insurers.name,
  contactEmail: insurers.contactEmail,
  contactPhone: insurers.contactPhone,
  address: insurers.address,
  policyPrefix: insurers.policyPrefix,
  status: insurers.status,
  createdAt: insurers.createdAt,
  updatedAt: insurers.updatedAt,
};
