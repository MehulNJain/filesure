import type { Story } from '../core/types';
import { formatINR, formatPct } from '../core/format';
import { CorrectedMark } from './CorrectedMark';

export function Hero({ story }: { story: Story }) {
  const { latest } = story;
  const yearEnd = `31 March ${Number(latest.fy.slice(0, 4)) + 1}`;

  return (
    <>
      <section id="top" className="hero" aria-labelledby="hero-title">
        <div className="wrap hero__grid">
          <div className="hero__text">
            <p className="hero__company">{story.company}</p>
            <h1 id="hero-title">{story.headline}</h1>
            <p className="hero__summary">{story.summary}</p>
          </div>

          {/* Printed like the box maker's certificate stamped on every carton. */}
          <div className="stamp" role="group" aria-label={`Results for the year to ${yearEnd}`}>
            <div className="stamp__ring">
              <p className="stamp__top">Year to {yearEnd}</p>
              <p className="stamp__label">Sales</p>
              <p className="stamp__big">{formatINR(latest.revenue!)}<CorrectedMark story={story} fy={latest.fy} /></p>
              <p className="stamp__label">Profit</p>
              <p className="stamp__mid">{formatINR(latest.profit!)}</p>
              {latest.growth !== null && (
                <p className="stamp__bottom">Sales {latest.growth >= 0 ? 'up' : 'down'} {formatPct(latest.growth)} on the year</p>
              )}
            </div>
          </div>
        </div>
        <div className="flute" aria-hidden />
      </section>

      <section className="oneminute" aria-labelledby="oneminute-title">
        <div className="wrap">
          <h2 id="oneminute-title" className="oneminute__title">The story in one minute</h2>
          <ul className="oneminute__list">
            {story.takeaways.map(t => <li key={t}>{t}</li>)}
          </ul>
        </div>
      </section>
    </>
  );
}
