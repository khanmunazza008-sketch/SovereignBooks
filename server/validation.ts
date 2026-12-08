export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(laterISO: string, earlierISO: string): number {
  const [y1, m1, d1] = earlierISO.split('-').map(Number);
  const [y2, m2, d2] = laterISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000);
}

export function isValidISODate(val: unknown): val is string {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidEmail(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function normalizeISBN(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidISBN(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const clean = normalizeISBN(raw);
  if (/^\d{9}[\dX]$/.test(clean)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const ch = clean[i];
      const val = ch === 'X' ? 10 : Number(ch);
      sum += val * (10 - i);
    }
    return sum % 11 === 0;
  }
  if (/^\d{13}$/.test(clean)) {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(clean[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return check === Number(clean[12]);
  }
  return false;
}

export function dollarsToCents(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const str = typeof val === 'number' ? val.toFixed(2) : String(val).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function centsToDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function cleanString(val: unknown, maxLen = 250): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}
