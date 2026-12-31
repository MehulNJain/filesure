import { describe, expect, it } from 'vitest';
import { buildStory, changeFromPrevious } from './story';
import { toIsoDate } from './clean';
import { formatINR, fyOf } from './format';
import { rawData } from '../data';

const story = buildStory(rawData);
const year = (fy: string) => story.years.find(y => y.fy === fy)!;
const kinds = story.issues.map(i => i.kind);

describe('helpers', () => {
  it('reads both date formats', () => {
    expect(toIsoDate('29/10/2019')).toBe('2019-10-29');
    expect(toIsoDate('2019-10-29')).toBe('2019-10-29');
    expect(toIsoDate('Oct 2019')).toBeNull();
  });
  it('formats rupees the Indian way', () => {
    expect(formatINR(1_840_000)).toBe('₹18.4 lakh');
    expect(formatINR(112_460_000)).toBe('₹11.25 crore');
    expect(formatINR(-2_260_000)).toBe('−₹22.6 lakh');
    expect(formatINR(100_000_000)).toBe('₹10 crore');
  });
  it('maps dates to Indian financial years', () => {
    expect(fyOf('2019-03-31')).toBe('2018-19');
    expect(fyOf('2019-04-01')).toBe('2019-20');
  });
});

describe('story from filings.json', () => {
  it('converts every unit to rupees', () => {
    expect(year('2016-17').revenue).toBe(1_840_000);
    expect(year('2018-19').revenue).toBe(21_470_000);
    expect(year('2022-23').revenue).toBe(63_800_000);
  });
  it('fixes the 2023-24 lakh/crore slip', () => {
    expect(year('2023-24').revenue).toBe(89_100_000);
    expect(year('2023-24').profit).toBe(7_700_000);
  });
  it('uses the revised 2021-22 accounts', () => {
    expect(year('2021-22').revenue).toBe(41_290_000);
  });
  it('leaves 2020-21 empty and measures 2021-22 growth over two years', () => {
    expect(year('2020-21').revenue).toBeNull();
    expect(year('2021-22').growthYears).toBe(2);
  });
  it('places the loan repayment after the loan', () => {
    const repaid = story.years.flatMap(y => y.events).find(e => e.id === 'S1190')!;
    expect(repaid.date > '2020-01-20').toBe(true);
    expect(repaid.note).toMatch(/between/);
  });
  it('counts the duplicated S1081 once', () => {
    expect(story.years.flatMap(y => y.events).filter(e => e.id === 'S1081')).toHaveLength(0);
    expect(kinds).toContain('duplicate');
  });
  it('reports every problem in the data', () => {
    for (const k of ['unit-mislabel', 'missing-year', 'revised', 'duplicate', 'mixed-units',
      'impossible-date', 'late-filing', 'missing-return', 'date-format', 'out-of-order'] as const) {
      expect(kinds).toContain(k);
    }
    expect(story.issues.find(i => i.kind === 'late-filing')!.years).toEqual(['2019-20']);
  });
  it('marks only years whose figures were adjusted', () => {
    expect(story.years.filter(y => y.corrected).map(y => y.fy)).toEqual(['2021-22', '2023-24']);
  });
  it('tells the headline', () => {
    expect(story.headline).toBe('Sales grew 61× in 8 years');
    expect(story.summary).toMatch(/^From ₹18.4 lakh in 2016-17 to ₹11.25 crore in 2024-25\./);
    expect(story.lossYears).toEqual(['2016-17', '2019-20']);
  });
  it('compares a year with the one before', () => {
    const c = changeFromPrevious(story.years, '2019-20')!;
    expect(c.prevFy).toBe('2018-19');
    expect(c.revenueDelta).toBe(19_830_000 - 21_470_000);
    expect(c.profitDelta).toBe(-2_260_000 - 1_820_000);
    expect(c.profitPct).toBeCloseTo(-2.24, 2);
  });
  it('skips the missing year and refuses a % change from a loss', () => {
    const c = changeFromPrevious(story.years, '2021-22')!;
    expect(c.prevFy).toBe('2019-20');
    expect(c.span).toBe(2);
    expect(c.profitPct).toBeNull();
    expect(changeFromPrevious(story.years, '2016-17')).toBeNull();
    expect(changeFromPrevious(story.years, '2020-21')).toBeNull();
  });
  it('groups the years into chapters', () => {
    expect(story.chapters.map(c => [c.kind, c.period])).toEqual([
      ['start', '2016-17'],
      ['growth', '2017-18 to 2018-19'],
      ['setback', '2019-20 to 2020-21'],
      ['recovery', '2021-22 to 2024-25'],
    ]);
    expect(story.chapters[1].summary).toBe('Sales climb from ₹18.4 lakh to ₹2.15 crore, and profit reaches ₹18.2 lakh.');
    expect(story.chapters[2].summary).toBe('Sales slip to ₹1.98 crore and the company loses ₹22.6 lakh. No accounts were filed for 2020-21.');
    expect(story.chapters.flatMap(c => c.years)).toEqual(story.years.map(y => y.fy));
  });
});
