import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { ApplicationResponse } from '../../../../core/services/admin.service';

export interface PreferencesDialogData {
  application: ApplicationResponse;
}

@Component({
  selector: 'app-preferences-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatIconModule, MatDividerModule],
  templateUrl: './preferences-dialog.component.html',
  styleUrls: ['./preferences-dialog.component.scss'],
})
export class PreferencesDialogComponent {
  dialogRef = inject<MatDialogRef<PreferencesDialogComponent>>(MatDialogRef);
  data = inject<PreferencesDialogData>(MAT_DIALOG_DATA);

  formatDate(date: string | undefined): string {
    if (!date) return 'Not specified';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
