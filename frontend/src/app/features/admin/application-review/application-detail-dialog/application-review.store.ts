import { Injectable, inject } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import {
  ApplicationFullDetails,
  ApplicationService,
  DocumentChecklistItem,
  DocumentWithComments,
  StudentProfile,
} from '../../../../core/services/application.service';
import { ApplicationStatus } from '../../../../core/models/status.model';
import { DocumentStatusChange, withStatusChanges } from './application-detail.helpers';
import { ApplicationDetailDialogData } from './application-detail-dialog.model';

/**
 * The application the review dialog shows and its document review: the loaded details, the
 * document statuses picked but not saved yet, the required-document checklist and saving.
 * Provided by the dialog, so each dialog has its own.
 */
@Injectable()
export class ApplicationReviewStore {
  private applicationService = inject(ApplicationService);
  private snackBar = inject(MatSnackBar);
  private data = inject<ApplicationDetailDialogData>(MAT_DIALOG_DATA);

  isLoading = true;
  isSaving = false;
  loadError: string | null = null;

  // Set when the status moved while the dialog stayed open, so closing still refreshes the list
  statusMoved = false;

  applicationDetails: ApplicationFullDetails | null = null;
  student: StudentProfile | null = null;
  documents: DocumentWithComments[] = [];
  documentChecklist: DocumentChecklistItem[] = [];

  // Track document status changes
  documentStatusChanges: Map<number, DocumentStatusChange> = new Map();

  get applicationId(): number {
    return this.data.applicationId;
  }

  loadApplicationDetails(): void {
    this.isLoading = true;
    this.loadError = null;

    this.applicationService.getApplicationFullDetails(this.data.applicationId).subscribe({
      next: (details) => {
        this.applicationDetails = details;
        this.student = details.studentProfile;
        this.documents = details.documents || [];
        this.documentChecklist = details.requiredDocumentsChecklist?.documents || [];
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Failed to load application details:', error);
        this.loadError = error.error?.message || 'Failed to load application details';
        this.isLoading = false;
      },
    });
  }

  recordStatus(status: string): void {
    if (this.applicationDetails) {
      this.applicationDetails = { ...this.applicationDetails, status };
    }
    this.statusMoved = true;
  }

  // saveReviewProgress refuses these three statuses, so offering the controls only ends in an error
  get canReviewDocuments(): boolean {
    const status = this.applicationDetails?.status;
    return (
      status !== ApplicationStatus.REJECTED &&
      status !== ApplicationStatus.EXPIRED &&
      status !== ApplicationStatus.CANCELLED
    );
  }

  // Document status management
  getDocumentCurrentStatus(doc: DocumentWithComments): string {
    const change = this.documentStatusChanges.get(doc.id);
    return change ? change.newStatus : doc.status;
  }

  onDocumentStatusChange(doc: DocumentWithComments, newStatus: string): void {
    if (doc.status === newStatus) {
      // If reverting to original, remove from changes
      this.documentStatusChanges.delete(doc.id);
    } else {
      this.documentStatusChanges.set(doc.id, {
        documentId: doc.id,
        originalStatus: doc.status,
        newStatus: newStatus,
      });
    }
    this.updateChecklistFromChanges();
  }

  private updateChecklistFromChanges(): void {
    // Update the checklist based on current status changes
    if (!this.applicationDetails?.requiredDocumentsChecklist?.documents) return;

    this.documentChecklist = withStatusChanges(
      this.applicationDetails.requiredDocumentsChecklist.documents,
      this.documentStatusChanges
    );
  }

  hasUnsavedChanges(): boolean {
    return this.documentStatusChanges.size > 0;
  }

  // Checklist calculations
  get requiredApprovedCount(): number {
    return this.documentChecklist.filter((c) => c.isRequired && c.status === 'APPROVED').length;
  }

  get requiredTotalCount(): number {
    return this.documentChecklist.filter((c) => c.isRequired).length;
  }

  get allRequiredApproved(): boolean {
    return this.requiredTotalCount > 0 && this.requiredApprovedCount === this.requiredTotalCount;
  }

  get checklistProgress(): number {
    if (this.requiredTotalCount === 0) return 0;
    return (this.requiredApprovedCount / this.requiredTotalCount) * 100;
  }

  // Save progress
  saveProgress(): void {
    if (!this.hasUnsavedChanges()) {
      this.snackBar.open('No changes to save', 'Close', { duration: 2000 });
      return;
    }

    this.isSaving = true;
    const documentUpdates = Array.from(this.documentStatusChanges.values()).map((change) => ({
      documentId: change.documentId,
      newStatus: change.newStatus,
    }));

    const request = {
      applicationId: this.data.applicationId,
      documentUpdates: documentUpdates,
    };

    this.applicationService.saveReviewProgress(request).subscribe({
      next: (response) => {
        if (response.success) {
          this.snackBar.open('Progress saved successfully', 'Close', { duration: 3000 });
          // Update local document statuses
          this.documents = this.documents.map((doc) => {
            const change = this.documentStatusChanges.get(doc.id);
            if (change) {
              return { ...doc, status: change.newStatus };
            }
            return doc;
          });
          // documentChecklist already has these changes applied. Make it the list the next change
          // rebuilds from, or the next rebuild drops what was just saved.
          if (this.applicationDetails?.requiredDocumentsChecklist) {
            this.applicationDetails.requiredDocumentsChecklist.documents = this.documentChecklist;
          }
          this.documentStatusChanges.clear();
        } else {
          this.snackBar.open('Failed to save progress', 'Close', { duration: 3000 });
        }
        this.isSaving = false;
      },
      error: (error) => {
        console.error('Failed to save progress:', error);
        this.snackBar.open(error.error?.message || 'Failed to save progress', 'Close', {
          duration: 5000,
        });
        this.isSaving = false;
      },
    });
  }
}
