import { BatchConfirmationResult } from '../../../core/models/allocation.models';
import {
  REVIEW_COLUMNS,
  SELECTION_COLUMNS,
  batchConfirmMessage,
  newBatchId,
  scoreRingStyle,
} from './staged-allocation.util';

const result = (over: Partial<BatchConfirmationResult>): BatchConfirmationResult => ({
  success: true,
  totalAttempted: 1,
  successCount: 1,
  failureCount: 0,
  ...over,
});

describe('staged allocation helpers', () => {
  it('columns_selectionAndReview_startWithTheirFirstColumn', () => {
    expect(SELECTION_COLUMNS[0]).toBe('select');
    expect(REVIEW_COLUMNS[REVIEW_COLUMNS.length - 1]).toBe('actions');
  });

  it('newBatchId_utcTime_formatsDateAndTime', () => {
    expect(newBatchId(new Date(Date.UTC(2026, 1, 3, 4, 5, 6, 789)))).toBe('BATCH-20260203040506');
  });

  it('scoreRingStyle_eachBand_returnsItsColourAndFill', () => {
    expect(scoreRingStyle(150)).toEqual({ '--score-pct': '75', '--ring-color': '#10b981' });
    expect(scoreRingStyle(100)).toEqual({ '--score-pct': '50', '--ring-color': '#f59e0b' });
    expect(scoreRingStyle(20)).toEqual({ '--score-pct': '10', '--ring-color': '#ef4444' });
    expect(scoreRingStyle(400)['--score-pct']).toBe('100');
  });

  it('batchConfirmMessage_eachOutcome_describesIt', () => {
    expect(batchConfirmMessage(result({}))).toBe('Confirmed 1 allocation');
    expect(batchConfirmMessage(result({ totalAttempted: 3, successCount: 3 }))).toBe(
      'Confirmed 3 allocations'
    );
    expect(
      batchConfirmMessage(result({ totalAttempted: 3, successCount: 2, failureCount: 1 }))
    ).toBe('Confirmed 2 of 3 allocations, 1 failed');
  });
});
