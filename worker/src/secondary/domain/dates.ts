/** Parse a SQLite datetime string ('YYYY-MM-DD HH:MM:SS' or ISO with Z/offset). */
export function parseDbDateTime(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = value.includes(' ') ? value.replace(' ', 'T') : value;
  return new Date(hasZone || normalized.includes('T') ? normalized : `${normalized}T00:00:00Z`);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** True when the lot's close time has already passed. */
export function isLotClosedByTime(closesAt: string | null): boolean {
  if (!closesAt) return false;
  const time = parseDbDateTime(closesAt).getTime();
  return Number.isNaN(time) ? false : Date.now() > time;
}
