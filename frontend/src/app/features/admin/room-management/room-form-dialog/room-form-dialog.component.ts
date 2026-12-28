import { Component, OnInit, inject } from '@angular/core';

import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { RoomService, RoomRequest, RoomResponse } from '../../../../core/services/room.service';
import { BuildingResponse } from '../../../../core/services/building.service';

@Component({
  selector: 'app-room-form-dialog',
  templateUrl: './room-form-dialog.component.html',
  styleUrls: ['./room-form-dialog.component.scss'],
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatIconModule,
  ],
})
export class RoomFormDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  private roomService = inject(RoomService);
  private snackBar = inject(MatSnackBar);
  dialogRef = inject<MatDialogRef<RoomFormDialogComponent>>(MatDialogRef);
  data = inject<{
    mode: 'create' | 'edit';
    room?: RoomResponse;
    buildings: BuildingResponse[];
  }>(MAT_DIALOG_DATA);

  roomForm: FormGroup;
  isSubmitting = false;

  constructor() {
    this.roomForm = this.fb.group({
      roomNumber: ['', Validators.required],
      buildingId: ['', Validators.required],
      capacity: [1, [Validators.required, Validators.min(1)]],
      currentOccupancy: [0, Validators.min(0)],
      monthlyRate: [null, Validators.min(0)],
      status: ['AVAILABLE', Validators.required],
    });
  }

  ngOnInit(): void {
    if (this.data.mode === 'edit' && this.data.room) {
      this.roomForm.patchValue({
        roomNumber: this.data.room.roomNumber,
        buildingId: this.data.room.buildingId,
        capacity: this.data.room.capacity,
        currentOccupancy: this.data.room.currentOccupancy,
        monthlyRate: this.data.room.monthlyRate,
        status: this.data.room.status,
      });
    }
  }

  onSubmit(): void {
    if (this.roomForm.valid) {
      this.isSubmitting = true;
      const roomData: RoomRequest = this.roomForm.value;

      const operation =
        this.data.mode === 'create'
          ? this.roomService.createRoom(roomData)
          : this.roomService.updateRoom(this.data.room!.id, roomData);

      operation.subscribe({
        next: () => {
          this.snackBar.open(
            `Room ${this.data.mode === 'create' ? 'created' : 'updated'} successfully`,
            'Close',
            { duration: 3000 }
          );
          this.dialogRef.close(true);
        },
        error: (error) => {
          console.error('Error saving room:', error);
          this.snackBar.open(error.error?.message || 'Failed to save room', 'Close', {
            duration: 5000,
          });
          this.isSubmitting = false;
        },
      });
    }
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }
}
