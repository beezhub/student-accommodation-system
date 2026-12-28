import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { RoomResponse } from '../../../../core/services/room.service';

@Component({
  selector: 'app-room-details-dialog',
  templateUrl: './room-details-dialog.component.html',
  styleUrls: ['./room-details-dialog.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatDividerModule,
  ],
})
export class RoomDetailsDialogComponent {
  public dialogRef = inject(MatDialogRef<RoomDetailsDialogComponent>);
  public data: { room: RoomResponse } = inject(MAT_DIALOG_DATA);

  constructor() {}

  getAvailableSpots(): number {
    return this.data.room.capacity - this.data.room.currentOccupancy;
  }

  getOccupancyPercentage(): number {
    return (this.data.room.currentOccupancy / this.data.room.capacity) * 100;
  }

  getOccupancyClass(): string {
    const percentage = this.getOccupancyPercentage();
    if (percentage === 0) return 'empty';
    if (percentage < 50) return 'low';
    if (percentage < 100) return 'medium';
    return 'full';
  }

  getStatusColor(): string {
    if (this.data.room.status === 'AVAILABLE') return 'primary';
    if (this.data.room.status === 'OCCUPIED') return 'accent';
    if (this.data.room.status === 'FULL') return 'warn';
    return '';
  }

  getStatusIcon(): string {
    switch (this.data.room.status) {
      case 'AVAILABLE':
        return 'check_circle';
      case 'OCCUPIED':
        return 'schedule';
      case 'FULL':
        return 'block';
      case 'MAINTENANCE':
        return 'build';
      default:
        return 'help';
    }
  }

  onClose(): void {
    this.dialogRef.close();
  }
}
