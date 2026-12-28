import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import {
  ProposalReviewHost,
  StagedProposalActionsService,
} from './staged-proposal-actions.service';
import { StagedAllocationService } from '../../../core/services/staged-allocation.service';
import { StagedAllocation } from '../../../core/models/allocation.models';

function proposal(id: number, status: StagedAllocation['status']): StagedAllocation {
  return { id, status } as unknown as StagedAllocation;
}

describe('StagedProposalActionsService', () => {
  function setup() {
    const staged = jasmine.createSpyObj<StagedAllocationService>('StagedAllocationService', [
      'confirmAllocation',
      'rejectAllocation',
      'confirmBatch',
      'getProposals',
    ]);
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      providers: [
        StagedProposalActionsService,
        { provide: StagedAllocationService, useValue: staged },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    const host: ProposalReviewHost = {
      batchId: 'BATCH-1',
      proposals: [],
      confirmedCount: 0,
      confirmErrors: [],
    };
    return { actions: TestBed.inject(StagedProposalActionsService), staged, snackBar, host };
  }

  it('confirm_proposedRow_marksItAndCountsIt', () => {
    const { actions, staged, snackBar, host } = setup();
    staged.confirmAllocation.and.returnValue(of({}) as never);
    const row = proposal(11, 'PROPOSED');

    actions.confirm(host, row, 'Allocation confirmed', 2000);

    expect(row.status).toBe('CONFIRMED');
    expect(host.confirmedCount).toBe(1);
    expect(snackBar.open).toHaveBeenCalledWith('Allocation confirmed', 'Close', {
      duration: 2000,
    });
  });

  it('confirm_rowNotProposed_callsNothing', () => {
    const { actions, staged, host } = setup();

    actions.confirm(host, proposal(11, 'REJECTED'), 'Allocation confirmed', 2000);

    expect(staged.confirmAllocation).not.toHaveBeenCalled();
  });

  it('confirm_serverFails_leavesTheRowAndShowsAMessage', () => {
    const { actions, staged, snackBar, host } = setup();
    spyOn(console, 'error');
    staged.confirmAllocation.and.returnValue(throwError(() => new Error('down')));
    const row = proposal(11, 'PROPOSED');

    actions.confirm(host, row, 'Allocation confirmed', 2000);

    expect(row.status).toBe('PROPOSED');
    expect(host.confirmedCount).toBe(0);
    expect(snackBar.open).toHaveBeenCalledWith('Failed to confirm allocation', 'Close', {
      duration: 3000,
    });
  });

  it('reject_proposedRow_sendsTheReasonAndMarksIt', () => {
    const { actions, staged, snackBar } = setup();
    staged.rejectAllocation.and.returnValue(of({ success: true }));
    const row = proposal(11, 'PROPOSED');

    actions.reject(row, 'Admin skipped in batch review', 'Allocation skipped');

    expect(staged.rejectAllocation).toHaveBeenCalledWith(11, 'Admin skipped in batch review');
    expect(row.status).toBe('REJECTED');
    expect(snackBar.open).toHaveBeenCalledWith('Allocation skipped', 'Close', { duration: 2000 });
  });

  it('reject_serverFails_leavesTheRowAndShowsAMessage', () => {
    const { actions, staged, snackBar } = setup();
    spyOn(console, 'error');
    staged.rejectAllocation.and.returnValue(throwError(() => new Error('down')));
    const row = proposal(11, 'PROPOSED');

    actions.reject(row, 'reason', 'Allocation skipped');

    expect(row.status).toBe('PROPOSED');
    expect(snackBar.open).toHaveBeenCalledWith('Failed to reject allocation', 'Close', {
      duration: 3000,
    });
  });

  it('confirmBatch_serverFails_showsAMessage', () => {
    const { actions, staged, snackBar, host } = setup();
    staged.confirmBatch.and.returnValue(throwError(() => new Error('down')));

    actions.confirmBatch(host);

    expect(snackBar.open).toHaveBeenCalledWith('Batch confirm failed', 'Close', {
      duration: 3000,
    });
    expect(host.confirmedCount).toBe(0);
  });

  it('confirmBatch_refreshFails_addsANoteToTheErrors', () => {
    const { actions, staged, host } = setup();
    host.proposals = [proposal(11, 'PROPOSED')];
    staged.confirmBatch.and.returnValue(
      of({
        success: false,
        totalAttempted: 1,
        successCount: 0,
        failureCount: 1,
        errors: ['Room is full'],
      })
    );
    staged.getProposals.and.returnValue(throwError(() => new Error('down')));

    actions.confirmBatch(host);

    expect(staged.getProposals).toHaveBeenCalledWith('BATCH-1', undefined, 0, 1);
    expect(host.confirmErrors).toEqual([
      'Room is full',
      'Could not refresh this list. Reload the page to see which rows were confirmed.',
    ]);
  });
});
