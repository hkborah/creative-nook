/**
 * Secondary Exchange panel / partners directory (own D1 database, binding
 * SECONDARY_PANEL_DB). Holds the independent Panel members (valuers), panel
 * applications, insurers and valuation signatories. Linked to the Secondary
 * database by integer ids without cross-database foreign keys.
 */
import { sql } from 'drizzle-orm';
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const panelMembers = sqliteTable('panel_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  // artist | gallerist | conservator | market_specialist | valuer
  role: text('role').notNull(),
  specialisation: text('specialisation'),
  bio: text('bio'),
  email: text('email'),
  phone: text('phone'),
  city: text('city'),
  status: text('status').notNull().default('active'),
  joinedAt: text('joined_at'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at'),
});

export const panelApplications = sqliteTable('panel_applications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  role: text('role'),
  experience: text('experience'),
  portfolioUrl: text('portfolio_url'),
  status: text('status').notNull().default('pending'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const insurers = sqliteTable('insurers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  contactEmail: text('contact_email'),
  contactPhone: text('contact_phone'),
  address: text('address'),
  policyPrefix: text('policy_prefix'),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at'),
});

/** Named signatories on each valuation (valuationId refers to SECONDARY_DB). */
export const valuationPanelists = sqliteTable(
  'valuation_panelists',
  {
    valuationId: integer('valuation_id').notNull(),
    panelMemberId: integer('panel_member_id')
      .notNull()
      .references(() => panelMembers.id),
    roleInValuation: text('role_in_valuation'),
    signedAt: text('signed_at'),
  },
  (t) => [primaryKey({ columns: [t.valuationId, t.panelMemberId] })],
);
