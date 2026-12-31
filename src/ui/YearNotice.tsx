import { Info, TriangleAlert } from 'lucide-react';
import type { Story } from '../core/types';
import { adjustmentFor, noteId, notesForYear } from './notes';

/** Tells the reader this year's data had problems, and links to how each was handled. */
export function YearNotice({ story, fy }: { story: Story; fy: string }) {
  const notes = notesForYear(story, fy);
  if (!notes.length) return null;
  const adjusted = Boolean(adjustmentFor(story, fy));
  const Icon = adjusted ? TriangleAlert : Info;

  return (
    <aside className={`notice ${adjusted ? 'notice--warn' : 'notice--info'}`} aria-label={`Data notes for ${fy}`}>
      <Icon className="notice__icon" aria-hidden size={18} />
      <div>
        <p className="notice__title">
          {adjusted ? 'Figures adjusted from the original filing' : 'Note on this year’s data'}
        </p>
        <ul className="notice__list">
          {notes.map(i => (
            <li key={i.title}>
              <a href={`#${noteId(story, i)}`}>{i.title}</a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
