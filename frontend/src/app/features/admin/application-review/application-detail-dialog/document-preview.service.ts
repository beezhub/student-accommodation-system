import { Injectable, OnDestroy, inject } from '@angular/core';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';

import { AdminService } from '../../../../core/services/admin.service';
import { DocumentWithComments } from '../../../../core/services/application.service';
import { DocumentPreviewType, previewTypeOf } from './application-detail.helpers';

/**
 * The inline previews and downloads of the review dialog's documents. Provided by the dialog, so
 * it lives as long as the dialog does and frees every blob URL when the dialog closes.
 */
@Injectable()
export class DocumentPreviewService implements OnDestroy {
  private adminService = inject(AdminService);
  private snackBar = inject(MatSnackBar);
  private sanitizer = inject(DomSanitizer);

  /** A document with an entry here has its preview open; null while it loads. */
  readonly urls = new Map<number, SafeResourceUrl | SafeUrl | null>();
  readonly types = new Map<number, DocumentPreviewType>();
  readonly loading = new Map<number, boolean>();
  readonly errors = new Map<number, boolean>();
  private subscriptions = new Map<number, Subscription>();

  download(doc: DocumentWithComments): void {
    this.adminService.downloadDocument(doc.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = doc.fileName;
        link.click();
        window.URL.revokeObjectURL(url);
        this.snackBar.open('Document downloaded', 'Close', { duration: 2000 });
      },
      error: (error) => {
        console.error('Failed to download document:', error);
        this.snackBar.open('Failed to download document', 'Close', { duration: 3000 });
      },
    });
  }

  /** Opens the preview, or closes it when it is already open. */
  toggle(doc: DocumentWithComments): void {
    if (this.urls.has(doc.id)) {
      this.clear(doc.id);
      return;
    }
    this.load(doc);
  }

  retry(doc: DocumentWithComments): void {
    this.load(doc);
  }

  private load(doc: DocumentWithComments): void {
    // Cancel any in-flight request for this doc
    this.subscriptions.get(doc.id)?.unsubscribe();

    this.loading.set(doc.id, true);
    this.errors.set(doc.id, false);
    this.urls.set(doc.id, null); // Mark as loading

    const sub = this.adminService.downloadDocument(doc.id).subscribe({
      next: (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const fileType = previewTypeOf(blob, doc.fileName);
        this.types.set(doc.id, fileType);
        // Use SafeUrl for images (SecurityContext.URL), SafeResourceUrl for iframes (SecurityContext.RESOURCE_URL)
        const safeUrl =
          fileType === 'image'
            ? this.sanitizer.bypassSecurityTrustUrl(url)
            : this.sanitizer.bypassSecurityTrustResourceUrl(url);
        this.urls.set(doc.id, safeUrl);
        this.loading.set(doc.id, false);
        this.subscriptions.delete(doc.id);
      },
      error: (error) => {
        console.error('Failed to load document preview:', error);
        this.loading.set(doc.id, false);
        this.errors.set(doc.id, true);
        this.subscriptions.delete(doc.id);
      },
    });

    this.subscriptions.set(doc.id, sub);
  }

  private clear(docId: number): void {
    // Cancel any in-flight request
    this.subscriptions.get(docId)?.unsubscribe();
    this.subscriptions.delete(docId);

    // Revoke the blob URL to free memory
    const previewUrl = this.urls.get(docId);
    if (previewUrl) {
      const urlString = (previewUrl as { changingThisBreaksApplicationSecurity?: unknown })
        .changingThisBreaksApplicationSecurity;
      if (typeof urlString === 'string' && urlString.startsWith('blob:')) {
        URL.revokeObjectURL(urlString);
      }
    }

    this.urls.delete(docId);
    this.types.delete(docId);
    this.loading.delete(docId);
    this.errors.delete(docId);
  }

  /** Cancels every in-flight preview request and revokes every blob URL. */
  clearAll(): void {
    const docIds = new Set([...this.urls.keys(), ...this.subscriptions.keys()]);
    docIds.forEach((docId) => this.clear(docId));
  }

  ngOnDestroy(): void {
    this.clearAll();
  }
}
