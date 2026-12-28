import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';

import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { DocumentViewerComponent } from './document-viewer/document-viewer.component';
import { DocumentService } from '../../../core/services/document.service';
import { ModernStatusBadgeComponent } from '../../../shared/modern-status-badge/modern-status-badge.component';
import { DocumentTypeService } from '../../../core/services/document-type.service';
import { DocumentType } from '../../../core/models/document-type.model';
import { ErrorHandlingService, ParsedError } from '../../../core/services/error-handling.service';
import { ErrorDisplayComponent } from '../../../shared/error-display/error-display.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';

// Material imports
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { confirmAction } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { User } from '../../../core/models/user.model';
import { DocumentExpiry, DocumentPreview } from '../../../core/models/document.model';
import { DocumentExpiryNoticeComponent } from './document-expiry-notice/document-expiry-notice.component';
import { PICKED_BUILDINGS_PARAM, pickedBuildingIds } from './picked-buildings';
import {
  DocumentSlot,
  buildSlots,
  formatFileSize,
  slotForType,
  slotPreview,
} from './document-slots';

export type { DocumentSlot } from './document-slots';

@Component({
  selector: 'app-documents',
  templateUrl: './documents.component.html',
  styleUrls: ['./documents.component.scss'],
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    DocumentViewerComponent,
    // Material modules
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatChipsModule,
    MatDividerModule,
    MatProgressBarModule,
    MatTooltipModule,
    ModernStatusBadgeComponent,
    ErrorDisplayComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
    DocumentExpiryNoticeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly documentService = inject(DocumentService);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly errorService = inject(ErrorHandlingService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);

  currentUser: User | null = null;
  selectedDocument: DocumentPreview | null = null;
  isUploading = false;
  isLoading = true;

  showUploadModal = false;
  selectedFile: File | null = null;
  uploadForm: FormGroup = this.fb.group({
    documentType: ['', Validators.required],
  });
  /** The slot being targeted for upload/replace. */
  activeSlot: DocumentSlot | null = null;

  // Error state
  loadError: ParsedError | null = null;
  uploadError: ParsedError | null = null;
  fileValidationErrors: string[] = [];

  // Upload progress
  uploadProgress = 0;
  uploadStatus: 'idle' | 'validating' | 'uploading' | 'complete' | 'error' = 'idle';

  /** Merged pack view — one entry per document type. */
  slots: DocumentSlot[] = [];

  allDocumentTypes: DocumentType[] = [];

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    this.loadPack();
  }

  /** Load document types and uploaded documents, then merge into slots. */
  loadPack(): void {
    this.isLoading = true;
    this.loadError = null;

    const picked = pickedBuildingIds(this.route.snapshot.queryParamMap.get(PICKED_BUILDINGS_PARAM));
    this.documentTypeService.getMyDocumentTypes(picked).subscribe({
      next: (types) => {
        this.allDocumentTypes = types;

        // Now load uploaded documents
        this.documentService.getUploadedDocuments().subscribe({
          next: (docs) => {
            this.isLoading = false;
            this.slots = buildSlots(this.allDocumentTypes, docs);
            this.cdr.markForCheck();
          },
          error: (err) => {
            this.isLoading = false;
            this.loadError = this.errorService.parseError(err);
            this.cdr.markForCheck();
          },
        });
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = this.errorService.parseError(err);
        this.cdr.markForCheck();
      },
    });
  }

  retryLoad(): void {
    this.loadPack();
  }

  /** Open the upload modal targeting a specific slot (upload or replace). */
  openUploadModal(slot: DocumentSlot): void {
    this.activeSlot = slot;
    this.showUploadModal = true;
    this.uploadForm.patchValue({ documentType: slot.typeId });
    this.selectedFile = null;
    this.resetUploadState();
  }

  /** The new copy of an expiring document, which may replace an approved one (GH-498). */
  openUploadFor(expiry: DocumentExpiry): void {
    const slot = slotForType(this.slots, expiry.documentTypeId, expiry.documentTypeName);
    if (slot) this.openUploadModal(slot);
  }

  closeUploadModal(): void {
    this.showUploadModal = false;
    this.uploadForm.reset();
    this.selectedFile = null;
    this.activeSlot = null;
    this.resetUploadState();
  }

  private resetUploadState(): void {
    this.uploadError = null;
    this.fileValidationErrors = [];
    this.uploadProgress = 0;
    this.uploadStatus = 'idle';
  }

  dismissUploadError(): void {
    this.uploadError = null;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (file) {
      this.uploadStatus = 'validating';
      this.fileValidationErrors = [];
      this.uploadError = null;

      const validation = this.documentService.validateFile(file);
      if (!validation.valid) {
        this.fileValidationErrors = validation.errors;
        this.selectedFile = null;
        this.uploadStatus = 'error';
        return;
      }

      this.selectedFile = file;
      this.uploadStatus = 'idle';
    }
  }

  uploadDocument(): void {
    if (!this.uploadForm.valid || !this.selectedFile) return;

    this.isUploading = true;
    this.uploadError = null;
    this.fileValidationErrors = [];
    this.uploadProgress = 0;
    this.uploadStatus = 'uploading';

    const selectedTypeId: number = this.uploadForm.get('documentType')?.value;

    this.documentService
      .uploadSingleDocumentWithProgress(this.selectedFile, selectedTypeId)
      .subscribe({
        next: (progress) => {
          this.uploadProgress = progress.progress;
          if (progress.status === 'complete') {
            this.isUploading = false;
            this.uploadStatus = 'complete';
            this.errorService.showSuccess('Document uploaded successfully!');
            setTimeout(() => {
              this.closeUploadModal();
              this.loadPack();
            }, 500);
          }
        },
        error: (error) => {
          this.isUploading = false;
          this.uploadStatus = 'error';
          this.uploadProgress = 0;
          this.uploadError = this.errorService.parseError(error);
          this.cdr.markForCheck();
        },
      });
  }

  retryUpload(): void {
    this.uploadDocument();
  }

  deleteDocument(slot: DocumentSlot): void {
    if (!slot.documentId) return;
    confirmAction(this.dialog, {
      title: 'Delete this document?',
      message: `Your "${slot.typeName}" upload is removed. You can upload it again at any time.`,
      confirmLabel: 'Delete',
      destructive: true,
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.documentService.deleteDocument(slot.documentId!).subscribe({
        next: () => {
          this.errorService.showSuccess('Document deleted.');
          this.loadPack();
        },
        error: (err) => {
          this.errorService.showErrorSnackbar(this.errorService.parseError(err));
          this.cdr.markForCheck();
        },
      });
    });
  }

  viewDocument(slot: DocumentSlot): void {
    if (!slot.documentId) return;
    this.selectedDocument = slotPreview(slot, slot.documentId);
  }

  closeViewer(): void {
    this.selectedDocument = null;
  }

  formatFileSize(bytes: number): string {
    return formatFileSize(bytes);
  }

  get uploadedCount(): number {
    return this.slots.filter((s) => s.status !== 'NOT_UPLOADED').length;
  }

  get requiredMissingCount(): number {
    return this.slots.filter((s) => s.isRequired && s.status === 'NOT_UPLOADED').length;
  }
}
