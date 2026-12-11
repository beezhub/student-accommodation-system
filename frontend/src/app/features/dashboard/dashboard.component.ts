import { OpenWindowsBannerComponent } from './open-windows-banner/open-windows-banner.component';
import { ReconfirmPlaceComponent } from './reconfirm-place/reconfirm-place.component';
import { StayExtensionComponent } from './stay-extension/stay-extension.component';
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { DocumentViewerComponent } from './documents/document-viewer/document-viewer.component';
import { DocumentService } from '../../core/services/document.service';
import { RoomAllocationResponse } from '../../core/services/room-allocation.service';
import { ApplicationService } from '../../core/services/application.service';
import { Application } from '../../core/models/application.model';
import { AllocationStatus } from '../../core/models/status.model';
import { ErrorHandlingService } from '../../core/services/error-handling.service';
import { WaitlistService, WaitlistPosition } from '../../core/services/waitlist.service';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule } from '@angular/material/dialog';
import { ModernStatusBadgeComponent } from '../../shared/modern-status-badge/modern-status-badge.component';
import { OfferExpiryComponent } from '../../shared/components/offer-expiry/offer-expiry.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { WaitlistStatusComponent } from '../../shared/components/waitlist-status/waitlist-status.component';
import { User } from '../../core/models/user.model';
import { DocumentData, DocumentPreview } from '../../core/models/document.model';
import { UploadedDocumentRow, documentPreviewOf, documentRowOf } from './dashboard-documents';
import {
  JourneyStep,
  compareByDateDesc,
  currentApplicationOf,
  greetingFor,
  journeyStepsFor,
  stageIndexOf,
} from './dashboard-journey';
import { RoomOfferStore } from './room-offer.store';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RoomOfferStore],
  imports: [
    OpenWindowsBannerComponent,
    ReconfirmPlaceComponent,
    StayExtensionComponent,
    CommonModule,
    RouterModule,
    DocumentViewerComponent,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    ModernStatusBadgeComponent,
    OfferExpiryComponent,
    SkeletonLoaderComponent,
    WaitlistStatusComponent,
  ],
})
export class DashboardComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly documentService = inject(DocumentService);
  private readonly applicationService = inject(ApplicationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly errorService = inject(ErrorHandlingService);
  private readonly waitlistService = inject(WaitlistService);
  private readonly offers = inject(RoomOfferStore);

  currentUser: User | null = null;
  selectedDocument: DocumentPreview | null = null;
  currentApplication: Application | null = null;

  isLoadingCurrentApplication = false;
  readonly AllocationStatus = AllocationStatus;

  applicationHistory: readonly Application[] = [];
  isLoadingApplications = false;

  /**
   * Empty until the API answers. These were three hard-coded rows that rendered in the
   * Documents card and the header count before any request completed, and the error branch never
   * cleared them, so a failed load left fabricated documents on screen permanently (GH-151).
   */
  uploadedDocuments: UploadedDocumentRow[] = [];

  roomAllocation: RoomAllocationResponse | null = null;
  isLoadingRoom = false;

  /** Response time message for PENDING / UNDER_REVIEW status. */
  responseTimeMessage: string | null = null;

  /** Null when the student has no active waiting-list entry (card is hidden). */
  waitlistPosition: WaitlistPosition | null = null;

  /** True while an accept or decline request is in flight. */
  get processing(): boolean {
    return this.offers.processing();
  }

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    if (!this.currentUser) {
      this.router.navigate(['/login']);
      return;
    }

    this.loadDocuments();
    this.loadRoomAllocation();
    this.loadApplicationHistory();
    this.loadResponseTimeSetting();
  }

  loadDocuments(): void {
    this.documentService.getUploadedDocuments().subscribe({
      next: (docs) => {
        this.uploadedDocuments = docs.map(documentRowOf);
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to fetch documents:', err);
        // Show the empty state rather than whatever was on screen before.
        this.uploadedDocuments = [];
        this.cdr.markForCheck();
        this.errorService.showWarning('Could not load your documents. Please refresh the page.');
      },
    });
  }

  loadRoomAllocation(): void {
    this.isLoadingRoom = true;
    this.offers.activeAllocation().subscribe({
      next: (allocation) => {
        this.roomAllocation = allocation;
        this.isLoadingRoom = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to fetch student profile:', err);
        this.errorService.showWarning(
          'Could not load room allocation info. Please refresh the page.'
        );
        this.isLoadingRoom = false;
        this.cdr.markForCheck();
      },
    });
  }

  acceptOffer(): void {
    if (!this.roomAllocation) return;

    this.offers.accept(this.roomAllocation).subscribe((updated) => {
      this.roomAllocation = updated;
      this.cdr.markForCheck();
    });
  }

  declineOffer(): void {
    if (!this.roomAllocation || !this.currentApplication) return;

    this.offers.decline(this.roomAllocation).subscribe((updated) => {
      // Null when the application was closed for reaching the maximum number of declines.
      if (updated) {
        this.roomAllocation = updated;
      }
      // Reload application to get updated status
      this.loadApplicationHistory();
      this.cdr.markForCheck();
    });
  }

  loadApplicationHistory(): void {
    this.isLoadingApplications = true;
    this.isLoadingCurrentApplication = true;
    this.applicationService.getMyApplications().subscribe({
      next: (applications) => {
        // Sort by createdAt descending (newest first)
        // Fallback to applicationDate if createdAt is not available
        this.applicationHistory = applications.sort(compareByDateDesc);

        // Set current application
        this.currentApplication = this.getCurrentApplication(applications);

        this.isLoadingApplications = false;
        this.isLoadingCurrentApplication = false;
        this.loadWaitlistPosition();
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to fetch application history:', err);
        this.errorService.showWarning('Could not load your applications. Please refresh the page.');
        this.applicationHistory = [];
        this.currentApplication = null;
        this.waitlistPosition = null;
        this.isLoadingApplications = false;
        this.isLoadingCurrentApplication = false;
        this.cdr.markForCheck();
      },
    });
  }

  /**
   * Fetches waitlist position only when the current application is
   * AWAITING_ALLOCATION (the only status under which a waiting-list entry can
   * exist). A 404 from the backend resolves to `null` and simply hides the
   * card — see WaitlistService.getMyPosition().
   */
  loadWaitlistPosition(): void {
    if (this.currentApplication?.status?.toUpperCase() !== 'AWAITING_ALLOCATION') {
      this.waitlistPosition = null;
      return;
    }

    this.waitlistService.getMyPosition().subscribe((position) => {
      this.waitlistPosition = position;
      this.cdr.markForCheck();
    });
  }

  /**
   * GH-152: this used to fetch `application_review_response_days` and promise students an update
   * "within N business days". Nothing in the backend read that setting — no job, no escalation, no
   * reminder — so it was a service level the system had no mechanism to keep. The setting is gone
   * and so is the promise; what remains is what is actually true.
   */
  loadResponseTimeSetting(): void {
    this.responseTimeMessage =
      'Your application is being reviewed. We\u2019ll notify you as soon as there\u2019s an update.';
    this.cdr.markForCheck();
  }

  /** The furthest-progressed application; see {@link currentApplicationOf}. */
  getCurrentApplication(applications: Application[]): Application | null {
    return currentApplicationOf(applications);
  }

  get timeOfDay(): string {
    return greetingFor(new Date().getHours());
  }

  get showResponseTimeMessage(): boolean {
    const status = this.currentApplication?.status?.toUpperCase();
    // SUBMITTED is not a backend status, so this hint never appeared on a just-submitted
    // application, which is the case it was built for (GH-151).
    return (status === 'PENDING' || status === 'UNDER_REVIEW') && !!this.responseTimeMessage;
  }

  get journeySteps(): JourneyStep[] {
    return journeyStepsFor(this.currentApplication?.status);
  }

  /** The track describes the happy path; REJECTED, EXPIRED and CANCELLED are off it. */
  get showJourney(): boolean {
    return stageIndexOf(this.currentApplication?.status) >= 0;
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  viewDocument(document: DocumentData) {
    this.selectedDocument = documentPreviewOf(document);
  }

  closeViewer() {
    this.selectedDocument = null;
  }
}
