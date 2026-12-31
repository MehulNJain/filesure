import type { Issue, Story } from '../core/types';
import { ADJUSTING_KINDS } from '../core/story';

/** Anchor of an issue's entry in "About the data". */
export const noteId = (story: Story, issue: Issue) => `data-note-${story.issues.indexOf(issue) + 1}`;

/** Issues worth flagging on a single year. Missing annual returns span most years, so they live only in the notes. */
export const notesForYear = (story: Story, fy: string) =>
  story.issues.filter(i => i.kind !== 'missing-return' && i.years.includes(fy));

export const adjustmentFor = (story: Story, fy: string) =>
  story.issues.find(i => ADJUSTING_KINDS.has(i.kind) && i.years.includes(fy));
