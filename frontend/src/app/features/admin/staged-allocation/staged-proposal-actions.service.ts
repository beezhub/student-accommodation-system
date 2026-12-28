import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { StagedAllocationService } from '../../../core/services/staged-allocation.service';
import { StagedAllocation } from '../../../core/models/allocation.models';
import { batchConfirmMessage } from './staged-allocation.util';

/** The review state the actions read and update. The component is the host. */
export interface ProposalReviewHost {
  batchId: string | null;
  proposals: StagedAllocation[];
  confirmedCount: number;
  confirmErrors: string[];
}

/**
 * The server round trips that confirm or reject proposals. Rows are marked in place, and rows
 * that are no longer PROPOSED are left alone. Provided by the component, so it uses the same
 * snack bar instance the component does.
 */
@Injectable()
export class StagedProposalActionsService {
  private stagedAllocationService = inject(StagedAllocationService);
  private snackBar = inject(MatSnackBar);

  confirm(
    host: ProposalReviewHost,
    proposal: StagedAllocation,
    message: string,
    duration: number
  ): void {
    if (proposal.status !== 'PROPOSED') return;
    this.stagedAllocationService.confirmAllocation(proposal.id).subscribe({
      next: () => {
        proposal.status = 'CONFIRMED';
        host.confirmedCount++;
        this.snackBar.open(message, 'Close', { duration });
      },
      error: (err) => {
        console.error('Confirm failed', err);
        this.snackBar.open('Failed to confirm allocation', 'Close', { duration: 3000 });
      },
    });
  }

  reject(proposal: StagedAllocation, reason: string, message: string): void {
    if (proposal.status !== 'PROPOSED') return;
    this.stagedAllocationService.rejectAllocation(proposal.id, reason).subscribe({
      next: () => {
        proposal.status = 'REJECTED';
        this.snackBar.open(message, 'Close', { duration: 2000 });
      },
      error: (err) => {
        console.error('Reject failed', err);
        this.snackBar.open('Failed to reject allocation', 'Close', { duration: 3000 });
      },
    });
  }

  /** Confirms every row of the host's batch that is still PROPOSED. */
  confirmBatch(host: ProposalReviewHost): void {
    this.stagedAllocationService.confirmBatch(host.batchId!).subscribe({
      next: (res) => {
        host.confirmedCount += res.successCount;
        host.confirmErrors = res.errors ?? [];
        this.snackBar.open(batchConfirmMessage(res), 'Close', { duration: 5000 });
        this.refreshProposalStatuses(host);
      },
      error: () => {
        this.snackBar.open('Batch confirm failed', 'Close', { duration: 3000 });
      },
    });
  }

  /**
   * Asks the server which rows ended up confirmed. The confirm answer cannot say: its ids are of
   * the new room allocations, and these rows are staged allocations.
   */
  private refreshProposalStatuses(host: ProposalReviewHost): void {
    this.stagedAllocationService
      .getProposals(host.batchId!, undefined, 0, host.proposals.length)
      .subscribe({
        next: (page) => {
          const statusById = new Map(page.content.map((p) => [p.id, p.status]));
          host.proposals.forEach((p) => (p.status = statusById.get(p.id) ?? p.status));
        },
        error: () => {
          host.confirmErrors = [
            ...host.confirmErrors,
            'Could not refresh this list. Reload the page to see which rows were confirmed.',
          ];
        },
      });
  }
}
