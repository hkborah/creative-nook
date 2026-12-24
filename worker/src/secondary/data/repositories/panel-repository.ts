import { asc, eq } from 'drizzle-orm';
import type { PanelDB } from '../../db/client';
import { insurers, panelMembers, valuationPanelists } from '../../db/panel-schema';
import { insurerColumns, panelMemberColumns } from '../panel-columns';

export type PanelMemberRow = Pick<
  typeof panelMembers.$inferSelect,
  keyof typeof panelMemberColumns
>;
export type InsurerRow = Pick<typeof insurers.$inferSelect, keyof typeof insurerColumns>;

export async function listPanelMembers(db: PanelDB): Promise<PanelMemberRow[]> {
  return db.select(panelMemberColumns).from(panelMembers).orderBy(asc(panelMembers.name)).all();
}

export async function insertPanelMember(
  db: PanelDB,
  values: typeof panelMembers.$inferInsert,
): Promise<PanelMemberRow | null> {
  const [row] = await db.insert(panelMembers).values(values).returning(panelMemberColumns);
  return row ?? null;
}

export async function findPanelMember(db: PanelDB, id: number): Promise<PanelMemberRow | null> {
  const [row] = await db
    .select(panelMemberColumns)
    .from(panelMembers)
    .where(eq(panelMembers.id, id))
    .limit(1);
  return row ?? null;
}

export async function updatePanelMember(
  db: PanelDB,
  id: number,
  values: Partial<typeof panelMembers.$inferInsert>,
): Promise<PanelMemberRow | null> {
  const [row] = await db
    .update(panelMembers)
    .set(values)
    .where(eq(panelMembers.id, id))
    .returning(panelMemberColumns);
  return row ?? null;
}

export async function listInsurers(db: PanelDB): Promise<InsurerRow[]> {
  return db.select(insurerColumns).from(insurers).orderBy(asc(insurers.name)).all();
}

export async function insertInsurer(
  db: PanelDB,
  values: typeof insurers.$inferInsert,
): Promise<InsurerRow | null> {
  const [row] = await db.insert(insurers).values(values).returning(insurerColumns);
  return row ?? null;
}

export async function findInsurer(db: PanelDB, id: number): Promise<InsurerRow | null> {
  const [row] = await db.select(insurerColumns).from(insurers).where(eq(insurers.id, id)).limit(1);
  return row ?? null;
}

export async function updateInsurer(
  db: PanelDB,
  id: number,
  values: Partial<typeof insurers.$inferInsert>,
): Promise<InsurerRow | null> {
  const [row] = await db
    .update(insurers)
    .set(values)
    .where(eq(insurers.id, id))
    .returning(insurerColumns);
  return row ?? null;
}

/** Record named panel members as signatories on a valuation (valuationId refers to SECONDARY_DB). */
export async function attachValuationPanelists(
  db: PanelDB,
  valuationId: number,
  members: Array<{ panelMemberId: number; roleInValuation?: string | null }>,
) {
  if (!members.length) return;
  for (const m of members) {
    await db
      .insert(valuationPanelists)
      .values({
        valuationId,
        panelMemberId: m.panelMemberId,
        roleInValuation: m.roleInValuation ?? null,
      })
      .onConflictDoNothing()
      .run();
  }
}
