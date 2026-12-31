import { buildStory } from '../core/story';
import { rawData } from '../data';
import { Hero } from './Hero';
import { lazy, Suspense } from 'react';
import { Timeline } from './Timeline';
import { DataNotes } from './DataNotes';

// Recharts is most of the JavaScript; loading it separately lets the hero paint first.
const MoneyCharts = lazy(() => import('./MoneyCharts').then(m => ({ default: m.MoneyCharts })));

// The data is static, so the story is built once when the module loads.
const story = buildStory(rawData);
const shortName = story.company.replace(/ Private Limited$/, '');

export function App() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="wrap topbar__inner">
          <a className="brand" href="#top" aria-label={shortName}>
            {shortName.split(' ')[0]}<span className="brand__rest"> {shortName.split(' ').slice(1).join(' ')}</span>
          </a>
          <nav aria-label="Sections">
            <ul className="nav">
              <li><a href="#money">Sales &amp; profit</a></li>
              <li><a href="#years">Year by year</a></li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main">
        <Hero story={story} />
        <Suspense fallback={<section id="money" className="money money--loading" aria-busy="true" />}>
          <MoneyCharts story={story} />
        </Suspense>
        <Timeline story={story} />
        <DataNotes story={story} />
      </main>
      <footer className="footer">
        <div className="wrap footer__inner">
          <p className="footer__name">{shortName}</p>
          <p>
            A story built from {rawData.filings.length} filing records.
            {story.note && <> {story.note}</>}
          </p>
        </div>
      </footer>
    </>
  );
}
