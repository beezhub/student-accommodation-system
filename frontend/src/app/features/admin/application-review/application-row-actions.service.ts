import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AdminService, ApplicationResponse } from '../../../core/services/admin.service';
import { ErrorHandlingService } from '../../../core/services/error-handling.service';
import { StagedAllocationService } from '../../../core/services/staged-allocation.service';
import {
  ApplicationDetailDialogComponent,
  ApplicationDetailDialogData,
  ApplicationDetailDialogResult,
} from './application-detail-dialog/application-detail-dialog.component';
import {
  AllocationChoiceDialogComponent,
  AllocationChoiceDialogData,
  AllocationChoiceResult,
} from './allocation-choice-dialog/allocation-choice-dialog.component';
import {
  PreferencesDialogComponent,
  PreferencesDialogData,
} from './preferences-dialog/preferences-dialog.component';

/**
 * The per-row actions of the application review list: the dialogs it opens, a status change and
 * the auto-allocation of one application. Each action calls `changed` once the list needs
 * reloading. Provided by ApplicationReviewComponent, so it shares that component's MatDialog.
 */
@Injectable()
export class ApplicationRowActions {
  private adminService = inject(AdminService);
  private stagedAllocationService = inject(StagedAllocationService);
  private snackBar = inject(MatSnackBar);
  private errorService = inject(ErrorHandlingService);
  private dialog = inject(MatDialog);

  updateStatus(application: ApplicationResponse, status: string, changed: () => void): void {
    this.adminService.updateApplicationStatus(application.id, status).subscribe({
      next: () => {
        this.errorService.showSuccess(`Application ${status.toLowerCase()} successfully`);
        changed();
      },
      error: (error) => {
        const parsedError = this.errorService.parseError(error);
        this.errorService.showErrorSnackbar(parsedError);
      },
    });
  }

  openDetail(application: ApplicationResponse, changed: () => void): void {
    const dialogRef = this.dialog.open(ApplicationDetailDialogComponent, {
      width: '850px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      data: { applicationId: application.id } as ApplicationDetailDialogData,
      disableClose: false,
    });

    dialogRef.afterClosed().subscribe((result: ApplicationDetailDialogResult | undefined) => {
      if (
        result &&
        (result.action === 'allocated' || result.action === 'rejected' || result.action === 'saved')
      ) {
        changed();
      }
    });
  }

  openAllocation(application: ApplicationResponse, changed: () => void): void {
    const dialogRef = this.dialog.open(AllocationChoiceDialogComponent, {
      width: '650px',
      maxWidth: '95vw',
      panelClass: 'allocation-choice-dialog',
      data: {
        applicationId: application.id,
        studentId: application.studentId,
      } as AllocationChoiceDialogData,
    });

    dialogRef.afterClosed().subscribe((result: AllocationChoiceResult | undefined) => {
      if (result && result.action === 'allocated') {
        changed();
      }
    });
  }

  openPreferences(application: ApplicationResponse): void {
    this.dialog.open(PreferencesDialogComponent, {
      width: '500px',
      data: { application } as PreferencesDialogData,
    });
  }

  autoAllocate(application: ApplicationResponse, changed: () => void): void {
    if (application.status !== 'AWAITING_ALLOCATION') {
      this.errorService.showWarning(
        'Application must be in "Awaiting Allocation" status for auto-allocation.'
      );
      return;
    }

    const batchId = `auto-${application.id}-${Date.now()}`;
    this.snackBar.open('Running auto-allocation...', 'Close', { duration: 2000 });

    this.stagedAllocationService.proposeAllocation([application.studentId], batchId).subscribe({
      next: (proposal) => {
        if (proposal.proposals && proposal.proposals.length > 0) {
          this.stagedAllocationService.confirmAllocation(proposal.proposals[0].id).subscribe({
            next: () => {
              this.errorService.showSuccess('Room allocated successfully!');
              changed();
            },
            error: (error) => {
              this.errorService.showErrorSnackbar(this.errorService.parseError(error));
            },
          });
        } else {
          this.enqueueWaitingList(application, changed);
        }
      },
      error: (error) => {
        const parsedError = this.errorService.parseError(error);
        if (
          parsedError.message.includes('No eligible') ||
          parsedError.message.includes('no room') ||
          parsedError.message.includes('No available rooms')
        ) {
          this.enqueueWaitingList(application, changed);
        } else {
          this.errorService.showErrorSnackbar(parsedError);
        }
      },
    });
  }

  private enqueueWaitingList(application: ApplicationResponse, changed: () => void): void {
    this.stagedAllocationService
      .enqueueWaitingList(application.studentId, application.id)
      .subscribe({
        next: (res) => {
          this.errorService.showWarning(
            res.message || 'No suitable room found. Student added to waiting list.'
          );
          changed();
        },
        error: () => {
          this.errorService.showWarning('No suitable room found for auto-allocation.');
        },
      });
  }
}
