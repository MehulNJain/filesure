export const LAKH = 1e5;
export const CRORE = 1e7;

const num = (v: number, digits: number) => String(Number(v.toFixed(digits)));

/** Rupees in the way an Indian business owner reads them: ₹18.4 lakh, ₹11.25 crore. */
export function formatINR(rupees: number): string {
  const sign = rupees < 0 ? '−' : '';
  const a = Math.abs(rupees);
  if (a >= CRORE) return `${sign}₹${num(a / CRORE, 2)} crore`;
  if (a >= LAKH) return `${sign}₹${num(a / LAKH, 1)} lakh`;
  return `${sign}₹${a.toLocaleString('en-IN')}`;
}

/** Compact form for chart axes: ₹5 Cr, ₹50 L. */
export function formatShort(rupees: number): string {
  const sign = rupees < 0 ? '−' : '';
  const a = Math.abs(rupees);
  if (a >= CRORE) return `${sign}₹${num(a / CRORE, 1)} Cr`;
  if (a >= LAKH) return `${sign}₹${num(a / LAKH, 0)} L`;
  return a === 0 ? '0' : `${sign}₹${a.toLocaleString('en-IN')}`;
}

export const formatPct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatMonth = (iso: string) => monthFmt.format(new Date(iso));

/** "2016-17" → "FY17", short enough for a phone-width axis. */
export const shortFy = (fy: string) => `FY${fy.slice(-2)}`;

/** Indian financial year (April to March) a date falls in. */
export function fyOf(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const start = Number(iso.slice(5, 7)) >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}

/** Every financial year from `first` to `last`, inclusive. */
export function fyRange(first: string, last: string): string[] {
  const out: string[] = [];
  for (let y = Number(first.slice(0, 4)); y <= Number(last.slice(0, 4)); y++) {
    out.push(`${y}-${String(y + 1).slice(2)}`);
  }
  return out;
}

/** "and"-joined list: a, b and c. */
export function listJoin(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
