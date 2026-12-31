import type { Chapter, ChapterKind, Filing, IssueKind, RawData, Story, Year, YearChange, YearEvent } from './types';
import { cleanFilings } from './clean';
import { formatINR, formatPct, fyOf, fyRange, listJoin } from './format';

/** Problems whose fix changed a year's own sales or profit figures. */
export const ADJUSTING_KINDS: ReadonlySet<IssueKind> = new Set(['unit-mislabel', 'revised']);

/** Most serious first: problems that changed a number before ones we only noted. */
const ISSUE_ORDER: IssueKind[] = [
  'unit-mislabel', 'missing-year', 'revised', 'duplicate', 'mixed-units', 'unreadable',
  'impossible-date', 'late-filing', 'missing-return', 'date-format', 'out-of-order',
];

function eventText(f: Filing, lastShareholders: number | undefined): string | null {
  switch (f.form) {
    case 'Incorporation':
      return `Company set up by ${listJoin(f.directors ?? [])} with ${formatINR(f.capital_inr ?? 0)} of capital.`;
    case 'Share allotment':
      return `Raised ${formatINR(f.raised_inr ?? 0)} by issuing ${(f.shares ?? 0).toLocaleString('en-IN')} new shares.`;
    case 'Loan registered':
      return `Took a ${formatINR(f.amount_inr ?? 0)} loan from ${f.lender}.`;
    case 'Loan repaid':
      return `Repaid the ${formatINR(f.amount_inr ?? 0)} ${f.lender} loan in full.`;
    case 'Director left':
      return `${f.name} stepped down as a director.`;
    case 'Director joined':
      return `${f.name} joined as a director.`;
    case 'Annual return':
      if (f.shareholders === undefined || f.shareholders === lastShareholders) return null;
      return lastShareholders === undefined
        ? `${f.shareholders} shareholders on record.`
        : `Shareholders rose from ${lastShareholders} to ${f.shareholders}.`;
    default:
      return null;
  }
}

function yearHeadline(y: Year, prev: Year | undefined, everProfitable: boolean): string {
  if (y.revenue === null || y.profit === null) return 'No accounts were filed for this year, so its results are unknown.';
  const sales = formatINR(y.revenue);
  if (!prev || prev.profit === null || y.growth === null) {
    return `First year of trading: ${sales} in sales and ${y.profit < 0 ? `a loss of ${formatINR(-y.profit)}` : `a profit of ${formatINR(y.profit)}`}.`;
  }
  const span = y.growthYears > 1 ? ` over ${y.growthYears} years` : '';
  const change = `Sales ${y.growth >= 0 ? 'up' : 'down'} ${formatPct(y.growth)}${span} to ${sales}`;
  if (y.profit < 0) return `${change}, and a loss of ${formatINR(-y.profit)}.`;
  if (prev.profit < 0) return `${change}, and ${everProfitable ? 'back in profit' : 'its first profit'}: ${formatINR(y.profit)}.`;
  return `${change}, with a profit of ${formatINR(y.profit)}.`;
}

const CHAPTER_TITLE: Record<ChapterKind, string> = {
  start: 'Start-up',
  growth: 'Growth',
  setback: 'Setback',
  recovery: 'Recovery and growth',
};

/** Groups years into chapters. A setback is a loss, a fall in sales, or a year with no accounts. */
export function buildChapters(years: Year[]): Chapter[] {
  const chapters: Chapter[] = [];
  years.forEach((y, i) => {
    const setback = y.revenue === null || (y.profit ?? 0) < 0 || (y.growth ?? 0) < 0;
    let kind: ChapterKind = i === 0 ? 'start' : setback ? 'setback' : 'growth';
    if (kind === 'growth' && chapters.some(c => c.kind === 'setback')) kind = 'recovery';
    const last = chapters.at(-1);
    if (last && last.kind === kind && kind !== 'start') last.years.push(y.fy);
    else chapters.push({ kind, title: CHAPTER_TITLE[kind], period: '', summary: '', years: [y.fy] });
  });

  const byFy = new Map(years.map(y => [y.fy, y]));
  for (const c of chapters) {
    c.period = c.years.length > 1 ? `${c.years[0]} to ${c.years.at(-1)}` : c.years[0];
    const ys = c.years.map(fy => byFy.get(fy)!);
    const known = ys.filter(y => y.revenue !== null && y.profit !== null) as (Year & { revenue: number; profit: number })[];
    const missing = ys.filter(y => y.revenue === null).map(y => y.fy);
    const first = known[0];
    const end = known.at(-1);
    const parts: string[] = [];

    if (c.kind === 'start' && first) {
      parts.push(`The company makes its first ${formatINR(first.revenue)} of sales and ${first.profit < 0 ? `a loss of ${formatINR(-first.profit)}` : `a profit of ${formatINR(first.profit)}`}.`);
    } else if (c.kind === 'setback') {
      const losses = known.filter(y => y.profit < 0);
      if (end) parts.push(`Sales ${(end.growth ?? 0) < 0 ? 'slip' : 'reach'} ${(end.growth ?? 0) < 0 ? 'to ' : ''}${formatINR(end.revenue)}${losses.length ? ` and the company loses ${formatINR(-losses.reduce((s, y) => s + y.profit, 0))}` : ''}.`);
      if (missing.length) parts.push(`No accounts were filed for ${listJoin(missing)}.`);
    } else if (first && end) {
      const before = years[years.findIndex(y => y.fy === first.fy) - 1];
      const from = c.kind === 'recovery' || !before?.revenue ? first : (before as typeof first);
      parts.push(known.length > 1 || from !== first
        ? `Sales climb from ${formatINR(from.revenue)} to ${formatINR(end.revenue)}, and profit reaches ${formatINR(end.profit)}.`
        : `Sales reach ${formatINR(end.revenue)} with a profit of ${formatINR(end.profit)}.`);
    }
    c.summary = parts.join(' ');
  }
  return chapters;
}

export function buildStory(data: RawData): Story {
  const { filings, accounts, issues } = cleanFilings(data.filings);
  if (!accounts.length) throw new Error('No readable accounts in the filings.');

  issues.sort((a, b) => ISSUE_ORDER.indexOf(a.kind) - ISSUE_ORDER.indexOf(b.kind));
  const firstFy = [filings[0] ? fyOf(filings[0].date) : accounts[0].fy, accounts[0].fy].sort()[0];
  const byFy = new Map(accounts.map(a => [a.fy, a]));

  let lastShareholders: number | undefined;
  let everProfitable = false;
  const years: Year[] = [];
  for (const fy of fyRange(firstFy, accounts.at(-1)!.fy)) {
    const a = byFy.get(fy);
    const prevIdx = years.findLastIndex(y => y.revenue !== null);
    const prev = years[prevIdx];
    const events: YearEvent[] = [];
    for (const f of filings.filter(f => f.form !== 'Accounts' && (f.financial_year ?? fyOf(f.date)) === fy)) {
      const text = eventText(f, lastShareholders);
      if (f.form === 'Annual return') lastShareholders = f.shareholders ?? lastShareholders;
      if (text) events.push({ id: f.id, date: f.date, text, note: f.dateNote });
    }
    const year: Year = {
      fy,
      revenue: a?.revenue ?? null,
      profit: a?.profit ?? null,
      margin: a ? a.profit / a.revenue : null,
      growth: a && prev?.revenue ? a.revenue / prev.revenue - 1 : null,
      growthYears: prev ? years.length - prevIdx : 0,
      headline: '',
      events,
      // Missing returns touch almost every year; flagging each one would bury the flags that matter.
      issues: issues.filter(i => i.kind !== 'missing-return' && i.years.includes(fy)).map(i => i.kind),
      // Only problems whose fix altered this year's own figures earn the * mark.
      corrected: issues.some(i => ADJUSTING_KINDS.has(i.kind) && i.years.includes(fy)),
    };
    year.headline = yearHeadline(year, prev, everProfitable);
    if ((a?.profit ?? -1) >= 0) everProfitable = true;
    years.push(year);
  }

  const reported = years.filter(y => y.revenue !== null) as (Year & { revenue: number; profit: number })[];
  const first = reported[0];
  const latest = reported.at(-1)!;
  const lossYears = reported.filter(y => y.profit < 0).map(y => y.fy);
  const span = Number(latest.fy.slice(0, 4)) - Number(first.fy.slice(0, 4));
  const multiple = latest.revenue / first.revenue;

  const compared = reported.filter(y => y.growth !== null);
  const dips = compared.filter(y => y.growth! < 0).map(y => y.fy);
  const takeaways: string[] = [
    dips.length
      ? `Sales rose in ${compared.length - dips.length} of the ${compared.length} years we can compare. The only ${dips.length > 1 ? 'dips were' : 'dip was'} ${listJoin(dips)}.`
      : 'Sales rose in every year we can compare.',
  ];
  if (lossYears.length) {
    const lastLoss = lossYears.at(-1)!;
    const allProfitSince = reported.filter(y => y.fy > lastLoss).every(y => y.profit >= 0);
    takeaways.push(
      `It made a loss in ${listJoin(lossYears)}${allProfitSince ? ', and has made a profit in every reported year since' : ''}.`,
    );
  }
  const raised = filings.filter(f => f.form === 'Share allotment').reduce((s, f) => s + (f.raised_inr ?? 0), 0);
  const loans = filings.filter(f => f.form === 'Loan registered');
  const repaid = new Set(filings.filter(f => f.form === 'Loan repaid').map(f => f.lender));
  const money = [
    raised ? `raised ${formatINR(raised)} by selling new shares` : '',
    ...loans.map(l => `borrowed ${formatINR(l.amount_inr ?? 0)} from ${l.lender}${repaid.has(l.lender) ? ', since repaid' : ''}`),
  ].filter(Boolean);
  if (money.length) takeaways.push(`To fund the growth it ${listJoin(money)}.`);

  return {
    company: data.company,
    note: data.note,
    headline: multiple >= 1
      ? `Sales grew ${multiple >= 10 ? Math.round(multiple) : multiple.toFixed(1)}× in ${span} years`
      : `Sales fell ${formatPct(1 - multiple)} in ${span} years`,
    summary: `From ${formatINR(first.revenue)} in ${first.fy} to ${formatINR(latest.revenue)} in ${latest.fy}. `
      + (latest.profit >= 0
        ? `In ${latest.fy} it made ${formatINR(latest.profit)} profit, keeping ${Math.round((latest.profit / latest.revenue) * 100)} paise of every rupee of sales.`
        : `In ${latest.fy} it made a loss of ${formatINR(-latest.profit)}.`),
    takeaways,
    years,
    chapters: buildChapters(years),
    issues,
    latest,
    lossYears,
  };
}

/** Compares a year with the last earlier year that has accounts. Null for the first year or a year with no accounts. */
export function changeFromPrevious(years: Year[], fy: string): YearChange | null {
  const i = years.findIndex(y => y.fy === fy);
  const cur = years[i];
  if (!cur || cur.revenue === null || cur.profit === null) return null;
  const p = years.slice(0, i).findLastIndex(y => y.revenue !== null);
  if (p < 0) return null;
  const prev = years[p] as Year & { revenue: number; profit: number };
  return {
    prevFy: prev.fy,
    span: i - p,
    revenueDelta: cur.revenue - prev.revenue,
    revenuePct: cur.revenue / prev.revenue - 1,
    profitDelta: cur.profit - prev.profit,
    profitPct: prev.profit > 0 ? cur.profit / prev.profit - 1 : null,
  };
}
