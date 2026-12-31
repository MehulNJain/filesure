import type { Story } from '../core/types';
import { noteId } from './notes';

export function DataNotes({ story }: { story: Story }) {
  if (!story.issues.length) return null;
  const adjusted = story.issues.filter(i => i.changesNumbers).length;
  return (
    <section id="data-notes" className="notes" aria-labelledby="notes-title">
      <div className="wrap">
        <h2 id="notes-title">About the data</h2>
        <p className="lead">
          Everything on this page comes from the company’s filings. The records had {story.issues.length} problems.
          We fixed {adjusted} of them before drawing the charts and noted the rest. Here is how we handled each one.
        </p>
        <ol className="notes__list">
          {story.issues.map(i => (
            <li key={i.title} id={noteId(story, i)} className="note" tabIndex={-1}>
              <p className={`note__badge ${i.changesNumbers ? 'note__badge--fixed' : ''}`}>
                {i.changesNumbers ? 'Fixed in the figures' : 'Noted, figures unchanged'}
              </p>
              <h3 className="note__title">{i.title}</h3>
              <dl className="note__body">
                <div><dt>What we found</dt><dd>{i.found}</dd></div>
                <div><dt>How we handled it</dt><dd>{i.handled}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
