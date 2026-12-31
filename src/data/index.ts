import raw from './filings.json';
import type { RawData } from '../core/types';

// Bundled at build time: no network request, no loading state.
// To swap in a live source later, replace this with a fetch that returns RawData.
export const rawData = raw as RawData;
