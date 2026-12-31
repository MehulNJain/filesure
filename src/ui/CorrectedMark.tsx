import type { Story } from '../core/types';
import { adjustmentFor, noteId } from './notes';

/** A small asterisk on an adjusted figure, linking to how it was adjusted. */
export function CorrectedMark({ story, fy }: { story: Story; fy: string }) {
  const issue = adjustmentFor(story, fy);
  if (!issue) return null;
  return (
    <a className="mark" href={`#${noteId(story, issue)}`} aria-label={`Adjusted figure: ${issue.title}`} title={issue.title}>
      *
    </a>
  );
}
