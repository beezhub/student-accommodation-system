import { BatchConfirmationResult } from '../../../core/models/allocation.models';

/** Columns of the step 1 table of students awaiting allocation. */
export const SELECTION_COLUMNS: readonly string[] = [
  'select',
  'studentName',
  'applicationCode',
  'preferredBuilding',
  'status',
];

/** Columns of the proposal tables, pending and under review. */
export const REVIEW_COLUMNS: readonly string[] = [
  'studentName',
  'room',
  'score',
  'warnings',
  'status',
  'actions',
];

/** A batch id in the format BATCH-YYYYMMDDHHMMSS, from the UTC time given. */
export function newBatchId(now: Date = new Date()): string {
  const timestamp = now
    .toISOString()
    .replace(/[-:T.]/g, '')
    .slice(0, 14);
  return `BATCH-${timestamp}`;
}

/** The CSS variables that draw a score ring: its fill out of 200 and its colour. */
export function scoreRingStyle(score: number): { [key: string]: string } {
  const maxScore = 200;
  const pct = Math.min(100, Math.round((score / maxScore) * 100));
  const color = score >= 140 ? '#10b981' : score >= 70 ? '#f59e0b' : '#ef4444';
  return { '--score-pct': `${pct}`, '--ring-color': color };
}

export function batchConfirmMessage(res: BatchConfirmationResult): string {
  if (res.failureCount > 0) {
    return `Confirmed ${res.successCount} of ${res.totalAttempted} allocations, ${res.failureCount} failed`;
  }
  return `Confirmed ${res.successCount} allocation${res.successCount === 1 ? '' : 's'}`;
}
