/** One record as it appears in filings.json. Every field beyond the first four is optional. */
export interface RawFiling {
  id: string;
  form: string;
  filed: string;
  financial_year: string | null;
  unit?: string;
  revenue?: number;
  profit?: number;
  note?: string;
  directors?: string[];
  capital_inr?: number;
  shareholders?: number;
  shares?: number;
  raised_inr?: number;
  lender?: string;
  amount_inr?: number;
  name?: string;
}

export interface RawData {
  company: string;
  note?: string;
  filings: RawFiling[];
}

/** A filing after cleaning: `date` is always ISO (yyyy-mm-dd). */
export interface Filing extends RawFiling {
  date: string;
  /** Set when the filed date was impossible and had to be estimated. */
  dateNote?: string;
}

/** One year's accounts, all amounts in rupees. */
export interface Accounts {
  fy: string;
  id: string;
  revenue: number;
  profit: number;
}

export type IssueKind =
  | 'unit-mislabel'
  | 'missing-year'
  | 'revised'
  | 'duplicate'
  | 'mixed-units'
  | 'impossible-date'
  | 'late-filing'
  | 'missing-return'
  | 'date-format'
  | 'out-of-order'
  | 'unreadable';

export interface Issue {
  kind: IssueKind;
  title: string;
  found: string;
  handled: string;
  ids: string[];
  /** Financial years this problem touches. */
  years: string[];
  /** True when handling it changed a number the reader sees. */
  changesNumbers: boolean;
}

export interface YearEvent {
  id: string;
  date: string;
  text: string;
  note?: string;
}

export interface Year {
  fy: string;
  revenue: number | null;
  profit: number | null;
  margin: number | null;
  /** Change in revenue against the previous year that has accounts. */
  growth: number | null;
  /** How many years that comparison spans (2 when a year is missing in between). */
  growthYears: number;
  headline: string;
  events: YearEvent[];
  issues: IssueKind[];
  /** True when this year's figures were adjusted from the raw filing. */
  corrected: boolean;
}

export type ChapterKind = 'start' | 'growth' | 'setback' | 'recovery';

/** A run of years that share one plot point: the start, growth, a setback, recovery. */
export interface Chapter {
  kind: ChapterKind;
  title: string;
  /** "2016-17", or "2017-18 to 2018-19". */
  period: string;
  summary: string;
  years: string[];
}

export interface Story {
  company: string;
  note?: string;
  headline: string;
  summary: string;
  takeaways: string[];
  years: Year[];
  chapters: Chapter[];
  issues: Issue[];
  latest: Year;
  lossYears: string[];
}

/** How a year compares with the previous year that has accounts. */
export interface YearChange {
  prevFy: string;
  /** Years between the two (2 when a year in between has no accounts). */
  span: number;
  revenueDelta: number;
  revenuePct: number;
  profitDelta: number;
  /** Null when last year was a loss or zero: a percentage of a loss means nothing. */
  profitPct: number | null;
}
