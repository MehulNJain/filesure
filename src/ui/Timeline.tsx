import type { Story, Year } from '../core/types';
import { formatDate, formatINR, formatPct } from '../core/format';
import { CorrectedMark } from './CorrectedMark';
import { YearNotice } from './YearNotice';

const chapterId = (i: number) => `chapter-${i + 1}`;

function YearEntry({ story, y }: { story: Story; y: Year }) {
  const tone = y.revenue === null ? 'missing' : y.profit! < 0 ? 'loss' : 'profit';
  return (
    <li className={`year year--${tone}`}>
      <h4 className="year__fy">{y.fy}</h4>
      <div className="year__body">
        {tone !== 'profit' && <p className="tag">{tone === 'loss' ? 'Loss year' : 'No accounts filed'}</p>}
        <p className="year__headline">{y.headline}</p>

        {y.revenue !== null && (
          <dl className="year__figures">
            <div><dt>Sales</dt><dd>{formatINR(y.revenue)}<CorrectedMark story={story} fy={y.fy} /></dd></div>
            <div><dt>Profit</dt><dd className={y.profit! < 0 ? 'down' : 'up'}>{formatINR(y.profit!)}</dd></div>
            <div><dt>Margin</dt><dd>{y.margin! < 0 ? '−' : ''}{formatPct(y.margin!)}</dd></div>
          </dl>
        )}

        {y.events.length > 0 && (
          <ul className="year__events">
            {y.events.map(e => (
              <li key={e.id}>
                <span className="year__date">{e.note ? 'Date unclear' : formatDate(e.date)}</span>
                <span>{e.text}</span>
              </li>
            ))}
          </ul>
        )}

        <YearNotice story={story} fy={y.fy} />
      </div>
    </li>
  );
}

export function Timeline({ story }: { story: Story }) {
  const byFy = new Map(story.years.map(y => [y.fy, y]));

  return (
    <section id="years" className="years" aria-labelledby="years-title">
      <div className="wrap">
        <h2 id="years-title">What happened, year by year</h2>
        <p className="lead">The company’s story falls into {story.chapters.length} chapters. Pick one to jump to it.</p>

        {/* The whole story at a glance: each chapter's width is the number of years it lasted. */}
        <nav aria-label="Chapters">
          <ol className="arc">
            {story.chapters.map((c, i) => (
              <li key={c.period} className={`arc__step arc__step--${c.kind}`} style={{ flexGrow: c.years.length }}>
                <a href={`#${chapterId(i)}`}>
                  <span className="arc__title">{c.title}</span>
                  <span className="arc__period">{c.period}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <ol className="chapters">
          {story.chapters.map((c, i) => (
            <li key={c.period} id={chapterId(i)} className={`chapter chapter--${c.kind}`}>
              <div className="chapter__head">
                <h3 className="chapter__title">{c.title}</h3>
                <p className="chapter__period">{c.period}</p>
                <p className="chapter__summary">{c.summary}</p>
              </div>
              <ol className="timeline">
                {c.years.map(fy => <YearEntry key={fy} story={story} y={byFy.get(fy)!} />)}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
