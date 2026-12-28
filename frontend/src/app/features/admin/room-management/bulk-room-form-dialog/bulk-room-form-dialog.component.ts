import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { RoomService, RoomRequest } from '../../../../core/services/room.service';
import { BuildingResponse } from '../../../../core/services/building.service';

@Component({
  selector: 'app-bulk-room-form-dialog',
  templateUrl: './bulk-room-form-dialog.component.html',
  styleUrls: ['./bulk-room-form-dialog.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatIconModule,
    MatChipsModule,
  ],
})
export class BulkRoomFormDialogComponent {
  private fb = inject(FormBuilder);
  private roomService = inject(RoomService);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  dialogRef = inject<MatDialogRef<BulkRoomFormDialogComponent>>(MatDialogRef);
  data = inject<{
    buildings: BuildingResponse[];
  }>(MAT_DIALOG_DATA);

  bulkForm: FormGroup;
  isSubmitting = false;
  generatedRoomNumbers: string[] = [];

  constructor() {
    this.bulkForm = this.fb.group({
      buildingId: ['', Validators.required],
      prefix: [''],
      startNumber: [1, [Validators.required, Validators.min(1)]],
      count: [5, [Validators.required, Validators.min(1), Validators.max(100)]],
      capacity: [2, [Validators.required, Validators.min(1)]],
    });

    this.bulkForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.generatePreview());
    this.generatePreview();
  }

  generatePreview(): void {
    const { prefix, startNumber, count } = this.bulkForm.value;
    if (!startNumber || !count || count < 1 || count > 100) {
      this.generatedRoomNumbers = [];
      return;
    }

    this.generatedRoomNumbers = [];
    for (let i = 0; i < count; i++) {
      this.generatedRoomNumbers.push(`${prefix || ''}${startNumber + i}`);
    }
  }

  onSubmit(): void {
    if (this.bulkForm.valid && this.generatedRoomNumbers.length > 0) {
      this.isSubmitting = true;
      const { buildingId, capacity } = this.bulkForm.value;

      const requests: RoomRequest[] = this.generatedRoomNumbers.map((roomNumber) => ({
        roomNumber,
        capacity,
        currentOccupancy: 0,
        status: 'AVAILABLE',
        buildingId,
      }));

      this.roomService.createBulkRooms(requests).subscribe({
        next: (rooms) => {
          this.snackBar.open(`Successfully created ${rooms.length} rooms`, 'Close', {
            duration: 3000,
          });
          this.dialogRef.close(true);
        },
        error: (error) => {
          console.error('Error creating rooms:', error);
          this.snackBar.open(
            error.error?.message || 'Failed to create rooms. Check for duplicate room numbers.',
            'Close',
            { duration: 5000 }
          );
          this.isSubmitting = false;
        },
      });
    }
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }
}
