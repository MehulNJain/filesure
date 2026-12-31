import type { Accounts, Filing, Issue, RawFiling } from './types';
import { formatDate, formatINR, formatMonth, fyOf, fyRange, listJoin } from './format';

const UNIT_IN_RUPEES: Record<string, number> = { rupees: 1, lakhs: 1e5, crores: 1e7 };

/** Accepts yyyy-mm-dd or dd/mm/yyyy. Returns ISO, or null when the date can't be read. */
export function toIsoDate(s: string | undefined): string | null {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

const byIdNumber = (a: Filing, b: Filing) => a.id.localeCompare(b.id, undefined, { numeric: true });
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export interface Cleaned {
  filings: Filing[];
  accounts: Accounts[];
  issues: Issue[];
}

/**
 * Turns the raw filings into data we can trust, recording every problem found
 * and what was done about it. Pure: same input, same output, no I/O.
 */
export function cleanFilings(raw: RawFiling[]): Cleaned {
  const issues: Issue[] = [];
  const add = (i: Issue) => issues.push(i);

  // 1. Dates: read both formats, drop records we can't place at all.
  const reformatted: Filing[] = [];
  const unreadable: string[] = [];
  let filings: Filing[] = [];
  for (const f of raw) {
    const date = toIsoDate(f.filed);
    if (!f?.id || !f.form || !date) {
      unreadable.push(f?.id ?? '(no id)');
      continue;
    }
    const filing = { ...f, date };
    if (date !== f.filed) reformatted.push(filing);
    filings.push(filing);
  }
  if (unreadable.length) {
    add({
      kind: 'unreadable', changesNumbers: true, ids: unreadable, years: [],
      title: 'Some records could not be read',
      found: `${listJoin(unreadable)} had no usable form name or date.`,
      handled: 'We left them out of the story.',
    });
  }
  if (reformatted.length) {
    add({
      kind: 'date-format', changesNumbers: false, ids: reformatted.map(f => f.id), years: [],
      title: 'A date was written the other way round',
      found: reformatted.map(f => `${f.id} gives its date as ${f.filed}, not year-month-day like the rest.`).join(' '),
      handled: `We read it as day/month/year: ${listJoin(reformatted.map(f => formatDate(f.date)))}.`,
    });
  }

  // 2. Exact duplicates (same record once the date is normalised).
  const seen = new Set<string>();
  const dupes: Filing[] = [];
  filings = filings.filter(f => {
    const key = JSON.stringify({ ...f, filed: f.date });
    if (seen.has(key)) {
      dupes.push(f);
      return false;
    }
    seen.add(key);
    return true;
  });
  if (dupes.length) {
    add({
      kind: 'duplicate', changesNumbers: true, ids: dupes.map(f => f.id),
      years: dupes.flatMap(f => (f.financial_year ? [f.financial_year] : [])),
      title: 'The same filing is listed twice',
      found: dupes.map(f => `${f.id} (${f.form.toLowerCase()}${f.financial_year ? ` for ${f.financial_year}` : ''}) appears twice with the same figures.`).join(' '),
      handled: 'We counted it once, so nothing is added up twice.',
    });
  }

  // 3. Order.
  const outOfOrder = filings.filter((f, i) => i > 0 && f.date < filings[i - 1].date);
  if (outOfOrder.length) {
    add({
      kind: 'out-of-order', changesNumbers: false, ids: outOfOrder.map(f => f.id), years: [],
      title: 'The filings were not in date order',
      found: `${outOfOrder.length} records appear after filings made later than them, including ${listJoin(outOfOrder.slice(0, 2).map(f => f.id))}.`,
      handled: 'We sorted everything by filing date before telling the story.',
    });
  }

  // 4. Impossible dates: a loan repaid before it was registered.
  const byId = [...filings].sort(byIdNumber);
  for (const repaid of filings.filter(f => f.form === 'Loan repaid')) {
    const taken = filings.find(f => f.form === 'Loan registered' && f.lender === repaid.lender);
    if (!taken || repaid.date >= taken.date) continue;
    // Record numbers otherwise rise with time, so the neighbours by id bracket the real date.
    // ponytail: assumes ids are issued in sequence; if that ever stops holding, mark the date unknown instead.
    const i = byId.indexOf(repaid);
    const before = byId[i - 1]?.date;
    const after = byId[i + 1]?.date;
    const original = repaid.date;
    repaid.date = before && before > taken.date ? before : taken.date;
    repaid.dateNote = before && after
      ? `Exact date unclear: filed between ${formatMonth(before)} and ${formatMonth(after)}`
      : 'Exact date unclear';
    add({
      kind: 'impossible-date', changesNumbers: false, ids: [repaid.id, taken.id], years: [fyOf(repaid.date)],
      title: 'A loan was repaid before it was taken',
      found: `${repaid.id} says the ${formatINR(repaid.amount_inr ?? 0)} ${repaid.lender ?? ''} loan was repaid on ${formatDate(original)}, but ${taken.id} shows the loan was only registered on ${formatDate(taken.date)}.`,
      handled: before && after
        ? `Record numbers rise with time, and ${repaid.id} sits between filings from ${formatMonth(before)} and ${formatMonth(after)}. We place the repayment there and mark its date as uncertain.`
        : 'We place the repayment after the loan and mark its date as uncertain.',
    });
  }

  filings.sort((a, b) => a.date.localeCompare(b.date) || byIdNumber(a, b));

  // 5. Accounts: one set per year, in rupees.
  const accountFilings = filings.filter(f => f.form === 'Accounts' && f.financial_year && f.unit && f.unit in UNIT_IN_RUPEES);
  const units = [...new Set(accountFilings.map(f => f.unit!))];
  if (units.length > 1) {
    add({
      kind: 'mixed-units', changesNumbers: true, ids: [], years: [],
      title: 'The accounts use three different units',
      found: `Some years are reported in ${listJoin(units.map(u => `${u} (${listJoin(accountFilings.filter(f => f.unit === u).map(f => f.financial_year!).filter((y, i, a) => a.indexOf(y) === i))})`))}. Plotted as-is, ₹18 lakh would look bigger than ₹6 crore.`,
      handled: 'We converted every figure to rupees, then show it in lakh or crore so it reads naturally.',
    });
  }

  const groups = new Map<string, Filing[]>();
  for (const f of accountFilings) groups.set(f.financial_year!, [...(groups.get(f.financial_year!) ?? []), f]);

  const accounts: Accounts[] = [];
  for (const [fy, group] of groups) {
    const chosen = group.find(f => /revis/i.test(f.note ?? '')) ?? group.at(-1)!;
    const factor = UNIT_IN_RUPEES[chosen.unit!];
    accounts.push({ fy, id: chosen.id, revenue: Math.round(chosen.revenue! * factor), profit: Math.round(chosen.profit! * factor) });

    if (group.length > 1) {
      const fmt = (f: Filing) => `${f.id} on ${formatDate(f.date)} (sales ${formatINR(f.revenue! * UNIT_IN_RUPEES[f.unit!])}${f.note ? `, marked “${f.note}”` : ''})`;
      add({
        kind: 'revised', changesNumbers: true, ids: group.map(f => f.id), years: [fy],
        title: `${fy} accounts were filed twice`,
        found: `Two different sets of accounts exist for ${fy}: ${listJoin(group.map(fmt))}.`,
        handled: `We use ${chosen.id}${chosen.note ? ', the revised version, because it replaces the original' : ', the latest filing'}.`,
      });
    }

    // Accounts are due by 30 October after the year ends in March.
    const first = group[0];
    const due = `${Number(fy.slice(0, 4)) + 1}-10-30`;
    if (first.date > due) {
      const months = Math.max(1, Math.round(daysBetween(due, first.date) / 30));
      add({
        kind: 'late-filing', changesNumbers: false, ids: [first.id], years: [fy],
        title: `${fy} accounts were filed late`,
        found: `They were filed on ${formatDate(first.date)}, about ${months} month${months > 1 ? 's' : ''} after the usual 30 October deadline.`,
        handled: 'We keep the figures and flag the delay. Late filing can bring penalties unless an official extension applied, and the data does not say which.',
      });
    }
  }
  accounts.sort((a, b) => a.fy.localeCompare(b.fy));

  // 6. A figure wildly out of line with its neighbours, that fits once the unit is corrected.
  // ponytail: neighbour-ratio check; only catches lakh↔crore slips (100×), not subtler typos.
  // Runs in place, so each year is compared with already-corrected neighbours.
  accounts.forEach((a, i) => {
    const near = [accounts[i - 1], accounts[i + 1]].filter(Boolean).map(n => n.revenue);
    if (!near.length) return;
    const ref = Math.exp(near.reduce((s, v) => s + Math.log(v), 0) / near.length);
    const ratio = a.revenue / ref;
    if (ratio > 1 / 20 && ratio < 20) return;
    const factor = [100, 1 / 100].find(k => ratio * k > 1 / 5 && ratio * k < 5);
    if (!factor) return;
    const fixed = { ...a, revenue: a.revenue * factor, profit: a.profit * factor };
    const src = accountFilings.find(f => f.id === a.id)!;
    const meant = factor === 100 ? 'crores' : 'lakhs';
    add({
      kind: 'unit-mislabel', changesNumbers: true, ids: [a.id], years: [a.fy],
      title: `${a.fy} figures were labelled in the wrong unit`,
      found: `${a.id} reports sales of ${src.revenue} ${src.unit}, which is ${formatINR(a.revenue)}. That is about ${Math.round(ratio * 100) || '<1'}% of the years either side, for a business that was growing steadily.`,
      handled: `We read it as ${src.revenue} ${meant}: sales of ${formatINR(fixed.revenue)} and profit of ${formatINR(fixed.profit)}, which fits the trend. This is our best judgement, not a confirmed figure.`,
    });
    accounts[i] = fixed;
  });

  // 7. Years with no accounts at all.
  if (accounts.length) {
    const all = fyRange(accounts[0].fy, accounts.at(-1)!.fy);
    const missing = all.filter(fy => !groups.has(fy));
    if (missing.length) {
      add({
        kind: 'missing-year', changesNumbers: false, ids: [], years: missing,
        title: `No accounts for ${listJoin(missing)}`,
        found: `There is no accounts filing for ${listJoin(missing)}, so sales and profit for ${missing.length > 1 ? 'those years' : 'that year'} are unknown.`,
        handled: 'The charts show a gap instead of guessing. Growth for the following year is measured against the last year we do have.',
      });
    }

    // 8. Annual returns (shareholder counts) missing.
    const withReturn = new Set(filings.filter(f => f.form === 'Annual return').map(f => f.financial_year));
    const noReturn = all.filter(fy => !withReturn.has(fy));
    if (noReturn.length) {
      add({
        kind: 'missing-return', changesNumbers: false, ids: [], years: noReturn,
        title: `Annual returns are missing for ${noReturn.length} of ${all.length} years`,
        found: `Annual returns, which list the shareholders, were filed only for ${listJoin(all.filter(fy => withReturn.has(fy)))}.`,
        handled: 'We only mention shareholder numbers for years that have a return, and do not guess the rest.',
      });
    }
  }

  return { filings, accounts, issues };
}
