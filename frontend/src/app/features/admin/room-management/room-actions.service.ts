import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { RoomResponse, RoomService } from '../../../core/services/room.service';
import { confirmAction } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

/**
 * Row actions of the room table that ask first and report the outcome. Provided by the
 * component, so it uses the same dialog and snack bar instances the component does.
 */
@Injectable()
export class RoomActionsService {
  private roomService = inject(RoomService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);

  /** Asks, deletes the room, and calls onDeleted once the server has removed it. */
  deleteRoom(room: RoomResponse, onDeleted: () => void): void {
    confirmAction(this.dialog, {
      title: 'Delete this room?',
      message: `Room "${room.roomNumber}" is removed permanently. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.roomService.deleteRoom(room.id).subscribe({
        next: () => {
          this.snackBar.open('Room deleted successfully', 'Close', { duration: 3000 });
          onDeleted();
        },
        error: (error) => {
          console.error('Failed to delete room:', error);
          const message: string | undefined = error?.error?.errors?.[0];
          this.snackBar.open(
            message || 'Failed to delete room. It may have active allocations.',
            'Close',
            { duration: 5000 }
          );
        },
      });
    });
  }
}
