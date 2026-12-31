import { useState, useSyncExternalStore } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Story } from '../core/types';
import { changeFromPrevious } from '../core/story';
import { formatINR, formatPct, formatShort, listJoin, shortFy } from '../core/format';
import { CorrectedMark } from './CorrectedMark';
import { YearNotice } from './YearNotice';

// Mirrors the CSS tokens; Recharts needs literal colours.
const C = { kraft: '#A8774A', up: '#2F7D4F', down: '#C2362B', grid: '#E6E2DA', axis: '#5B5346' };

type Series = 'revenue' | 'profit';
const SERIES: { key: Series; label: string }[] = [
  { key: 'revenue', label: 'Sales' },
  { key: 'profit', label: 'Profit' },
];

const NARROW = '(max-width: 30rem)';
const useNarrow = () => useSyncExternalStore(
  cb => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
  () => matchMedia(NARROW).matches,
);

/** A round step (1, 2, 2.5 or 5 × 10ⁿ) at least as big as `x`. */
function niceStep(x: number): number {
  const pow = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 2.5, 5, 10].map(m => m * pow).find(v => v >= x)!;
}

/** Round ticks above zero; below zero, only as much room as the biggest loss needs. */
function axisFor(values: number[]) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const step = niceStep(max / 3 || 1);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return { domain: [min < 0 ? min * 1.3 : 0, top] as [number, number], ticks };
}

const signed = (v: number) => `${v < 0 ? '−' : '+'}${formatINR(Math.abs(v))}`;

function Change({ pct, delta, prevFy }: { pct: number | null; delta: number; prevFy: string }) {
  const up = delta >= 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <p className={`detail__change ${up ? 'up' : 'down'}`}>
      <Icon aria-hidden size={16} strokeWidth={2.5} />
      <span>
        {pct !== null && <strong>{formatPct(pct)} </strong>}
        {signed(delta)} <span className="detail__vs">vs {prevFy}</span>
      </span>
    </p>
  );
}

function YearDetail({ story, index, show, onStep }: {
  story: Story; index: number; show: Record<Series, boolean>; onStep: (d: -1 | 1) => void;
}) {
  const { years } = story;
  const y = years[index];
  const c = changeFromPrevious(years, y.fy);
  const skipped = c && c.span > 1 ? years.slice(index - c.span + 1, index).map(s => s.fy) : [];

  let profitNote: string | null = null;
  if (c && y.profit !== null) {
    const prevProfit = y.profit - c.profitDelta;
    if (prevProfit < 0 && y.profit >= 0) profitNote = 'Back in profit';
    else if (prevProfit >= 0 && y.profit < 0) profitNote = 'Turned to a loss';
    else if (prevProfit < 0 && y.profit < 0) profitNote = c.profitDelta >= 0 ? 'Smaller loss' : 'Bigger loss';
  }

  return (
    <div className="detail" aria-live="polite">
      <div className="detail__head">
        <button type="button" className="detail__step" onClick={() => onStep(-1)} disabled={index === 0} aria-label="Previous year">
          <ChevronLeft aria-hidden size={20} />
        </button>
        <p className="detail__fy">{y.fy}<CorrectedMark story={story} fy={y.fy} /></p>
        <button type="button" className="detail__step" onClick={() => onStep(1)} disabled={index === years.length - 1} aria-label="Next year">
          <ChevronRight aria-hidden size={20} />
        </button>
      </div>

      {y.revenue === null || y.profit === null ? (
        <p className="detail__empty">No accounts were filed for this year, so sales and profit are unknown.</p>
      ) : (
        <dl className="detail__rows">
          {show.revenue && (
            <div className="detail__row">
              <dt><span className="swatch swatch--sales" aria-hidden /> Sales</dt>
              <dd className="detail__value">{formatINR(y.revenue)}</dd>
              {c && <dd><Change pct={c.revenuePct} delta={c.revenueDelta} prevFy={c.prevFy} /></dd>}
            </div>
          )}
          {show.profit && (
            <div className="detail__row">
              <dt><span className={`swatch ${y.profit < 0 ? 'swatch--loss' : 'swatch--profit'}`} aria-hidden /> {y.profit < 0 ? 'Loss' : 'Profit'}</dt>
              <dd className={`detail__value ${y.profit < 0 ? 'down' : ''}`}>{formatINR(y.profit)}</dd>
              {c && (
                <dd>
                  {profitNote && <p className="detail__note">{profitNote}</p>}
                  {/* A percentage only means something when both years made a profit. */}
                  <Change pct={c.profitPct !== null && y.profit >= 0 ? c.profitPct : null} delta={c.profitDelta} prevFy={c.prevFy} />
                </dd>
              )}
            </div>
          )}
        </dl>
      )}

      {!c && y.revenue !== null && <p className="detail__foot">First year of trading, so there is nothing to compare with.</p>}
      {skipped.length > 0 && <p className="detail__foot">Compared with {c!.prevFy} because {listJoin(skipped)} has no accounts.</p>}
      <YearNotice story={story} fy={y.fy} />
    </div>
  );
}

export function MoneyCharts({ story }: { story: Story }) {
  const { years } = story;
  const narrow = useNarrow();
  const [show, setShow] = useState<Record<Series, boolean>>({ revenue: true, profit: true });
  const [selected, setSelected] = useState(() => years.findLastIndex(y => y.revenue !== null));

  const rows = years.map(y => ({ fy: y.fy, label: shortFy(y.fy), revenue: y.revenue, profit: y.profit }));
  const corrected = years.filter(y => y.corrected).map(y => shortFy(y.fy));
  const onlyOne = Number(show.revenue) + Number(show.profit) === 1;
  const pick = (i: unknown) => {
    const n = Number(i);
    if (Number.isInteger(n) && n >= 0 && n < years.length) setSelected(n);
  };
  const axis = axisFor(years.flatMap(y => [show.revenue ? y.revenue : null, show.profit ? y.profit : null]).filter((v): v is number => v !== null));
  const dim = (i: number) => (i === selected ? 1 : 0.45);

  return (
    <section id="money" className="money" aria-labelledby="money-title">
      <div className="wrap">
        <h2 id="money-title">How sales and profit changed</h2>
        <p className="lead">Hover over or tap a year to see how it compares with the year before.</p>

        <div className="fin">
          <fieldset className="chips">
            <legend className="sr-only">Show on chart</legend>
            {SERIES.map(s => (
              <label key={s.key} className={`chip chip--${s.key}`}>
                <input
                  type="checkbox"
                  checked={show[s.key]}
                  // At least one series stays on, so the chart is never empty.
                  disabled={show[s.key] && onlyOne}
                  onChange={e => setShow(v => ({ ...v, [s.key]: e.target.checked }))}
                />
                <span className="swatch" aria-hidden />
                {s.label}
              </label>
            ))}
          </fieldset>

          <YearDetail story={story} index={selected} show={show} onStep={d => setSelected(i => i + d)} />

          <div
            className="fin__chart"
            role="group"
            aria-label="Sales and profit by year. Use the left and right arrow keys to change the year."
            onKeyDown={e => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              setSelected(i => Math.min(years.length - 1, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1))));
            }}
          >
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={rows}
                margin={{ top: 22, right: 4, left: 0, bottom: 0 }}
                barGap={2}
                barCategoryGap="22%"
                onMouseMove={s => s?.activeTooltipIndex != null && pick(s.activeTooltipIndex)}
                onClick={s => s?.activeTooltipIndex != null && pick(s.activeTooltipIndex)}
                accessibilityLayer
              >
                <CartesianGrid vertical={false} stroke={C.grid} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tick={{ fill: C.axis, fontSize: 12 }}
                  tickFormatter={(l: string) => (narrow ? `’${l.slice(2)}` : l)} />
                <YAxis tickFormatter={formatShort} tickLine={false} axisLine={false} width={58} tick={{ fill: C.axis, fontSize: 12 }}
                  domain={axis.domain} ticks={axis.ticks} allowDataOverflow />
                {/* Drives the hover highlight; the numbers live in the panel, which also works by tap. */}
                <Tooltip content={() => null} cursor={{ fill: 'rgba(168,119,74,0.12)' }} />
                <ReferenceLine y={0} stroke={C.axis} />
                {rows.filter(r => r.revenue === null).map(r => (
                  <ReferenceLine key={r.label} x={r.label} stroke={C.axis} strokeDasharray="2 4"
                    label={{ value: 'Not filed', position: 'top', fill: C.axis, fontSize: 11 }} />
                ))}
                {show.revenue && (
                  <Bar dataKey="revenue" name="Sales" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                    {rows.map((r, i) => <Cell key={r.label} fill={C.kraft} fillOpacity={dim(i)} />)}
                  </Bar>
                )}
                {show.profit && (
                  <Bar dataKey="profit" name="Profit" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                    {rows.map((r, i) => <Cell key={r.label} fill={(r.profit ?? 0) < 0 ? C.down : C.up} fillOpacity={dim(i)} />)}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="money__foot">
          <details className="table-toggle">
            <summary>Show the figures as a table</summary>
            <div className="table-scroll">
              <table>
                <caption className="sr-only">Sales and profit by financial year</caption>
                <thead>
                  <tr><th scope="col">Year</th><th scope="col">Sales</th><th scope="col">Profit</th><th scope="col">Margin</th><th scope="col">Sales change</th></tr>
                </thead>
                <tbody>
                  {years.map(y => (
                    <tr key={y.fy}>
                      <th scope="row">{y.fy}<CorrectedMark story={story} fy={y.fy} /></th>
                      <td>{y.revenue === null ? 'Not filed' : formatINR(y.revenue)}</td>
                      <td className={y.profit !== null && y.profit < 0 ? 'down' : ''}>{y.profit === null ? '–' : formatINR(y.profit)}</td>
                      <td>{y.margin === null ? '–' : `${y.margin < 0 ? '−' : ''}${formatPct(y.margin)}`}</td>
                      <td>{y.growth === null ? '–' : `${y.growth < 0 ? '−' : '+'}${formatPct(y.growth)}${y.growthYears > 1 ? ` over ${y.growthYears} yrs` : ''}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {corrected.length > 0 && (
            <p className="money__note">
              {listJoin(corrected)} adjusted from the raw filings. <a href="#data-notes">About the data</a>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
