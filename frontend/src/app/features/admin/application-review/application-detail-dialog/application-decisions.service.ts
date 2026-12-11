import { Injectable, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { ApplicationService } from '../../../../core/services/application.service';
import { AdminService } from '../../../../core/services/admin.service';
import { ApplicationStatus, canApplicationTransition } from '../../../../core/models/status.model';
import { confirmAction } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { askForReason } from '../../../../shared/components/reason-dialog/reason-dialog.component';
import { nextStepHint } from './application-detail.helpers';
import { ApplicationDetailDialogResult } from './application-detail-dialog.model';
import { ApplicationReviewStore } from './application-review.store';

/**
 * The decisions the review dialog offers on an application: mark under review, request
 * changes, approve, move to allocation and reject, with which of them the status allows, and
 * closing the dialog with the result the list needs. Provided by the dialog, next to
 * ApplicationReviewStore, and opens its confirm and reason dialogs with the dialog's MatDialog.
 */
@Injectable()
export class ApplicationDecisions {
  private fb = inject(FormBuilder);
  private applicationService = inject(ApplicationService);
  private adminService = inject(AdminService);
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);
  private dialogRef = inject<MatDialogRef<unknown, ApplicationDetailDialogResult>>(MatDialogRef);
  private store = inject(ApplicationReviewStore);

  isRejecting = false;
  isApproving = false;
  isMovingToAllocation = false;
  isMarkingUnderReview = false;
  isRequestingChanges = false;

  // Rejection form
  rejectionForm: FormGroup = this.fb.group({
    reason: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]],
  });
  showRejectionForm = false;

  // Review flow. The reviewer claims a pending application, reads the documents, then decides here.
  get isBusy(): boolean {
    return (
      this.store.isSaving ||
      this.isMovingToAllocation ||
      this.isRejecting ||
      this.isApproving ||
      this.isMarkingUnderReview ||
      this.isRequestingChanges
    );
  }

  get canMarkUnderReview(): boolean {
    return canApplicationTransition(
      this.store.applicationDetails?.status,
      ApplicationStatus.UNDER_REVIEW
    );
  }

  get canRequestChanges(): boolean {
    return canApplicationTransition(
      this.store.applicationDetails?.status,
      ApplicationStatus.CHANGES_REQUESTED
    );
  }

  // Not the state machine alone: ALLOCATED may also move to AWAITING_ALLOCATION, but that is the
  // offer-cancelled path, and the move-to-allocation endpoint only accepts APPROVED.
  get canMoveToAllocation(): boolean {
    return this.store.applicationDetails?.status === ApplicationStatus.APPROVED;
  }

  get canReject(): boolean {
    return canApplicationTransition(
      this.store.applicationDetails?.status,
      ApplicationStatus.REJECTED
    );
  }

  /** What happens next when this dialog has no decision to offer. */
  get nextStepHint(): string | null {
    return nextStepHint(this.store.applicationDetails?.status);
  }

  markUnderReview(): void {
    this.isMarkingUnderReview = true;
    this.applicationService.markUnderReview(this.store.applicationId).subscribe({
      next: (updated) => {
        this.snackBar.open('Application marked as under review', 'Close', { duration: 3000 });
        this.isMarkingUnderReview = false;
        this.store.recordStatus(updated.status);
      },
      error: (error) => {
        console.error('Failed to mark under review:', error);
        this.snackBar.open(error.error?.message || 'Failed to mark under review', 'Close', {
          duration: 5000,
        });
        this.isMarkingUnderReview = false;
      },
    });
  }

  requestChanges(): void {
    // The reason reaches the student as the whole explanation of what to fix, so it is validated
    // rather than accepted as whatever `prompt` returned, which included a single space (GH-157).
    askForReason(this.dialog, {
      title: 'Request changes',
      message: 'The student sees this, and it is the only guidance they get on what to change.',
      label: 'What needs to change?',
      placeholder: 'e.g. The proof of registration is for the wrong academic year.',
      confirmLabel: 'Request changes',
    }).subscribe((reason) => {
      if (!reason) return;
      this.isRequestingChanges = true;
      this.applicationService.requestChanges(this.store.applicationId, reason).subscribe({
        next: (updated) => {
          this.snackBar.open('Changes requested from the student', 'Close', { duration: 3000 });
          this.isRequestingChanges = false;
          this.dialogRef.close({
            action: 'saved',
            applicationId: this.store.applicationId,
            newStatus: updated.status,
          } as ApplicationDetailDialogResult);
        },
        error: (error) => {
          console.error('Failed to request changes:', error);
          this.snackBar.open(error.error?.message || 'Failed to request changes', 'Close', {
            duration: 5000,
          });
          this.isRequestingChanges = false;
        },
      });
    });
  }

  moveToAllocation(): void {
    if (!this.store.allRequiredApproved) {
      this.snackBar.open('All required documents must be approved first', 'Close', {
        duration: 3000,
      });
      return;
    }

    // Save any pending changes first
    if (this.store.hasUnsavedChanges()) {
      this.snackBar.open('Please save your progress before moving to allocation', 'Close', {
        duration: 3000,
      });
      return;
    }

    this.isMovingToAllocation = true;
    this.applicationService.moveToAllocationPhase(this.store.applicationId).subscribe({
      next: () => {
        this.snackBar.open('Application moved to allocation phase', 'Close', { duration: 3000 });
        this.isMovingToAllocation = false;
        this.dialogRef.close({
          action: 'allocated',
          applicationId: this.store.applicationId,
          newStatus: 'AWAITING_ALLOCATION',
        } as ApplicationDetailDialogResult);
      },
      error: (error) => {
        console.error('Failed to move to allocation:', error);
        this.snackBar.open(error.error?.message || 'Failed to move to allocation phase', 'Close', {
          duration: 5000,
        });
        this.isMovingToAllocation = false;
      },
    });
  }

  // Approve Application and move to allocation
  approveApplication(): void {
    if (!this.store.allRequiredApproved) {
      this.snackBar.open('All required documents must be approved first', 'Close', {
        duration: 3000,
      });
      return;
    }

    if (this.store.hasUnsavedChanges()) {
      this.snackBar.open('Please save your progress before approving', 'Close', {
        duration: 3000,
      });
      return;
    }

    this.isApproving = true;

    // First approve the application, then move to allocation
    this.adminService.updateApplicationStatus(this.store.applicationId, 'APPROVED').subscribe({
      next: (updatedApp) => {
        // If auto-allocation already moved the app past APPROVED, skip moveToAllocationPhase
        if (updatedApp.status !== 'APPROVED') {
          this.snackBar.open('Application approved and moved to allocation', 'Close', {
            duration: 3000,
          });
          this.isApproving = false;
          this.dialogRef.close({
            action: 'allocated',
            applicationId: this.store.applicationId,
            newStatus: updatedApp.status,
          } as ApplicationDetailDialogResult);
          return;
        }
        // Application is APPROVED but not yet allocated — explicitly move to allocation phase
        this.applicationService.moveToAllocationPhase(this.store.applicationId).subscribe({
          next: () => {
            this.snackBar.open('Application approved and moved to allocation', 'Close', {
              duration: 3000,
            });
            this.isApproving = false;
            this.dialogRef.close({
              action: 'allocated',
              applicationId: this.store.applicationId,
              newStatus: 'AWAITING_ALLOCATION',
            } as ApplicationDetailDialogResult);
          },
          error: (error) => {
            console.error('Failed to move to allocation:', error);
            this.snackBar.open(
              `Application approved, but not moved to allocation: ${
                error.error?.message || 'please try again'
              }`,
              'Close',
              {
                duration: 5000,
              }
            );
            this.isApproving = false;
            // Stay open: the approval stands, and Move to Allocation is the way to finish it.
            this.store.recordStatus(ApplicationStatus.APPROVED);
          },
        });
      },
      error: (error) => {
        console.error('Failed to approve application:', error);
        this.snackBar.open(error.error?.message || 'Failed to approve application', 'Close', {
          duration: 5000,
        });
        this.isApproving = false;
      },
    });
  }

  // Rejection
  toggleRejectionForm(): void {
    this.showRejectionForm = !this.showRejectionForm;
    if (!this.showRejectionForm) {
      this.rejectionForm.reset();
    }
  }

  rejectApplication(): void {
    if (this.rejectionForm.invalid) {
      return;
    }

    this.isRejecting = true;
    const reason = this.rejectionForm.get('reason')?.value;

    this.adminService
      .updateApplicationStatus(this.store.applicationId, 'REJECTED', reason)
      .subscribe({
        next: () => {
          this.snackBar.open('Application rejected', 'Close', { duration: 3000 });
          this.isRejecting = false;
          this.dialogRef.close({
            action: 'rejected',
            applicationId: this.store.applicationId,
            newStatus: 'REJECTED',
          } as ApplicationDetailDialogResult);
        },
        error: (error) => {
          console.error('Failed to reject application:', error);
          this.snackBar.open(error.error?.message || 'Failed to reject application', 'Close', {
            duration: 5000,
          });
          this.isRejecting = false;
        },
      });
  }

  // Close dialog
  closeDialog(): void {
    if (!this.store.hasUnsavedChanges()) {
      this.close();
      return;
    }
    confirmAction(this.dialog, {
      title: 'Discard your changes?',
      message: 'This review has unsaved changes. Closing now loses them.',
      confirmLabel: 'Discard and close',
      cancelLabel: 'Keep editing',
      destructive: true,
    }).subscribe((discard) => {
      if (discard) this.close();
    });
  }

  private close(): void {
    const result: ApplicationDetailDialogResult = this.store.statusMoved
      ? {
          action: 'saved',
          applicationId: this.store.applicationId,
          newStatus: this.store.applicationDetails?.status,
        }
      : { action: 'closed', applicationId: this.store.applicationId };
    this.dialogRef.close(result);
  }
}
