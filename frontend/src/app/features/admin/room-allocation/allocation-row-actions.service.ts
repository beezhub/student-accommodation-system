import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import {
  RoomAllocationResponse,
  RoomAllocationService,
} from '../../../core/services/room-allocation.service';
import { confirmAction } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

/**
 * Row actions of the allocation table that ask first and report the outcome. Each calls onDone
 * once the server has accepted the change. Provided by the component, so it uses the same dialog
 * and snack bar instances the component does.
 */
@Injectable()
export class AllocationRowActionsService {
  private allocationService = inject(RoomAllocationService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);

  endAllocation(allocation: RoomAllocationResponse, onDone: () => void): void {
    confirmAction(this.dialog, {
      title: 'End this allocation?',
      message: `${allocation.studentFirstName} ${allocation.studentLastName} will no longer hold this room, and the bed is released.`,
      confirmLabel: 'End allocation',
      destructive: true,
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.allocationService.endAllocation(allocation.id).subscribe({
        next: () => {
          this.snackBar.open('Allocation ended successfully', 'Close', { duration: 3000 });
          onDone();
        },
        error: (error) => {
          console.error('Failed to end allocation:', error);
          this.snackBar.open('Failed to end allocation', 'Close', { duration: 5000 });
        },
      });
    });
  }

  deleteAllocation(allocation: RoomAllocationResponse, onDone: () => void): void {
    confirmAction(this.dialog, {
      title: 'Delete this allocation?',
      message: `The record for ${allocation.studentFirstName} ${allocation.studentLastName} is removed permanently. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.allocationService.deleteAllocation(allocation.id).subscribe({
        next: () => {
          this.snackBar.open('Allocation deleted successfully', 'Close', { duration: 3000 });
          onDone();
        },
        error: (error) => {
          console.error('Failed to delete allocation:', error);
          this.snackBar.open('Failed to delete allocation', 'Close', { duration: 5000 });
        },
      });
    });
  }

  checkIn(allocation: RoomAllocationResponse, onDone: () => void): void {
    confirmAction(this.dialog, {
      title: 'Confirm check-in?',
      message: `${allocation.studentFirstName} ${allocation.studentLastName} takes up room ${
        allocation.roomNumber ?? ''
      } from now.`,
      confirmLabel: 'Check in',
    }).subscribe((confirmed) => {
      if (confirmed) this.performCheckIn(allocation, false, onDone);
    });
  }

  /**
   * A check-in past its deadline is refused with 409 rather than silently allowed, and the admin
   * is asked whether to override. An admin checking someone in slightly late is a judgement they
   * may legitimately want to make; overriding is recorded against the allocation (GH-197).
   *
   * <p>The message match is on the phrase the backend's guard produces. Keep the two in step.
   */
  private performCheckIn(
    allocation: RoomAllocationResponse,
    overrideDeadline: boolean,
    onDone: () => void
  ): void {
    this.allocationService.checkIn(allocation.id, overrideDeadline).subscribe({
      next: () => {
        this.snackBar.open('Check-in confirmed successfully', 'Close', { duration: 3000 });
        onDone();
      },
      error: (error) => {
        const message: string | undefined = error?.error?.errors?.[0];
        const deadlinePassed =
          !overrideDeadline && error?.status === 409 && message?.includes('check-in deadline');

        if (deadlinePassed) {
          confirmAction(this.dialog, {
            title: 'The check-in deadline has passed',
            message: `${message}\n\nOverriding is recorded against this allocation.`,
            confirmLabel: 'Check in anyway',
            destructive: true,
          }).subscribe((override) => {
            if (override) this.performCheckIn(allocation, true, onDone);
          });
          return;
        }

        console.error('Failed to confirm check-in:', error);
        this.snackBar.open(message || 'Failed to confirm check-in', 'Close', { duration: 5000 });
      },
    });
  }

  checkOut(allocation: RoomAllocationResponse, onDone: () => void): void {
    confirmAction(this.dialog, {
      title: 'Confirm check-out?',
      message: `${allocation.studentFirstName} ${allocation.studentLastName} moves out and the bed is released.`,
      confirmLabel: 'Check out',
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.allocationService.checkOut(allocation.id).subscribe({
        next: () => {
          this.snackBar.open('Check-out confirmed successfully', 'Close', { duration: 3000 });
          onDone();
        },
        error: (error) => {
          console.error('Failed to confirm check-out:', error);
          this.snackBar.open('Failed to confirm check-out', 'Close', { duration: 5000 });
        },
      });
    });
  }
}
