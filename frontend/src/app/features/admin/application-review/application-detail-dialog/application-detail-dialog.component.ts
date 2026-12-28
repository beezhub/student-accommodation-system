import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';

import { ModernStatusBadgeComponent } from '../../../../shared/modern-status-badge/modern-status-badge.component';
import { DocumentCommentSectionComponent } from '../../../shared/components/document-comment-section/document-comment-section.component';
import { TimeagoPipe } from '../../../../shared/pipes/timeago.pipe';
import { ApplicationFlagsComponent } from '../application-flags/application-flags.component';
import { ApplicationDecisions } from './application-decisions.service';
import {
  checklistClass,
  checklistIcon,
  formatLongDate,
  studentInitials,
} from './application-detail.helpers';
import { ApplicationReviewStore } from './application-review.store';
import { DocumentPreviewService } from './document-preview.service';

export type {
  ApplicationDetailDialogData,
  ApplicationDetailDialogResult,
} from './application-detail-dialog.model';

/**
 * The admin review dialog for one application. The loaded application and its document review
 * live in ApplicationReviewStore, the decisions in ApplicationDecisions and the document
 * previews in DocumentPreviewService; this component wires them to the template.
 */
@Component({
  selector: 'app-application-detail-dialog',
  standalone: true,
  imports: [
    ApplicationFlagsComponent,
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    MatCardModule,
    MatDividerModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule,
    MatExpansionModule,
    MatListModule,
    MatMenuModule,
    ModernStatusBadgeComponent,
    DocumentCommentSectionComponent,
    TimeagoPipe,
  ],
  templateUrl: './application-detail-dialog.component.html',
  styleUrls: ['./application-detail-dialog.component.scss'],
  providers: [ApplicationReviewStore, ApplicationDecisions, DocumentPreviewService],
})
export class ApplicationDetailDialogComponent implements OnInit {
  readonly store = inject(ApplicationReviewStore);
  readonly decisions = inject(ApplicationDecisions);
  readonly previews = inject(DocumentPreviewService);

  // Expanded document panels
  expandedDocumentId: number | null = null;

  // Expanded comments section
  expandedCommentsId: number | null = null;

  readonly getChecklistIcon = checklistIcon;
  readonly getChecklistClass = checklistClass;
  readonly formatDate = formatLongDate;

  ngOnInit(): void {
    this.store.loadApplicationDetails();
  }

  toggleDocumentExpanded(docId: number): void {
    this.expandedDocumentId = this.expandedDocumentId === docId ? null : docId;
  }

  toggleComments(docId: number): void {
    this.expandedCommentsId = this.expandedCommentsId === docId ? null : docId;
  }

  getInitials(): string {
    return studentInitials(this.store.student);
  }
}
