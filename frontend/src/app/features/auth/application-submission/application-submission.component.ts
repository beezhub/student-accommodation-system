import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ApplicationService } from '../../../core/services/application.service';
import { StudentService } from '../../../core/services/student.service';
import { InstitutionService } from '../../../core/services/institution.service';
import { BuildingResponse } from '../../../core/services/building.service';
import { ApplyOptionsService } from '../../../core/services/apply-options.service';
import { ErrorHandlingService, ParsedError } from '../../../core/services/error-handling.service';
import { CommonModule } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ErrorDisplayComponent } from '../../../shared/error-display/error-display.component';
import { BuildingGalleryComponent } from '../../dashboard/applications/building-gallery/building-gallery.component';
import { CompanyCheckPanelComponent } from '../../dashboard/applications/new-application/company-check-panel/company-check-panel.component';
import { CompanyCheck } from '../../dashboard/applications/new-application/company-checks';
import { CompanyChecksStore } from '../../dashboard/applications/new-application/company-checks.store';
import { User } from '../../../core/models/user.model';
import { contentOf } from '../../../core/models/page-response.model';
import { StudentResponse } from '../../../core/models/student.model';
import { GENDER_OPTIONS } from '../../../core/utils/gender';
import {
  MISSING_INSTITUTION,
  createApplicationForm,
  searchBuildings,
} from './application-submission.form';
import { ApplicationDraftStore } from './application-draft.store';
import { DocumentReadinessStore } from './document-readiness.store';

@Component({
  selector: 'app-application-submission',
  templateUrl: './application-submission.component.html',
  styleUrls: ['./application-submission.component.css'],
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatCheckboxModule,
    ErrorDisplayComponent,
    BuildingGalleryComponent,
    CompanyCheckPanelComponent,
  ],
  providers: [CompanyChecksStore, DocumentReadinessStore, ApplicationDraftStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationSubmissionComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly applicationService = inject(ApplicationService);
  private readonly studentService = inject(StudentService);
  private readonly institutionService = inject(InstitutionService);
  private readonly applyOptions = inject(ApplyOptionsService);
  private readonly companyChecks = inject(CompanyChecksStore);
  private readonly errorService = inject(ErrorHandlingService);
  private readonly cdr = inject(ChangeDetectorRef);
  /** Keeps, checks and saves what the student enters. */
  private readonly draft = inject(ApplicationDraftStore);
  /** The document readiness checklist, for the company of the first picked building. */
  readonly docs = inject(DocumentReadinessStore);

  applicationForm: FormGroup = createApplicationForm(this.fb);
  currentUser: User | null = null;
  studentId: number | null = null;
  studentInstitutionId: number | null = null;
  institutionName = '';
  /** Every building the student can apply to; {@link buildings} is what the search shows. */
  allBuildings: BuildingResponse[] = [];
  buildings: BuildingResponse[] = [];
  loadError: ParsedError | null = null;
  isRetrying = false;

  get isSubmitting(): boolean {
    return this.draft.submitting();
  }

  get submitError(): ParsedError | null {
    return this.draft.error();
  }

  set submitError(error: ParsedError | null) {
    this.draft.error.set(error);
  }

  get hasAllRequiredDocs(): boolean {
    return this.docs.hasAll;
  }

  get checks(): CompanyCheck[] {
    return this.companyChecks.checks();
  }

  get selectedIds(): number[] {
    return this.applicationForm.get('preferredBuildingIds')?.value ?? [];
  }

  get canSubmit(): boolean {
    return (
      this.applicationForm.valid &&
      this.hasAllRequiredDocs &&
      !this.isSubmitting &&
      this.companyChecks.allReady
    );
  }

  /** Student profile data, used for pre-populating deferred fields */
  studentProfile: StudentResponse | null = null;

  readonly genderOptions = GENDER_OPTIONS;

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    if (!this.currentUser) {
      this.router.navigate(['/login']);
      return;
    }

    this.applicationService.hasActiveApplication().subscribe((hasActive) => {
      if (hasActive) {
        this.errorService.showWarning(
          'You already have an active application. You can track it in your dashboard.'
        );
        this.router.navigate(['/dashboard']);
        return;
      }
      this.loadStudentProfile();
    });

    this.docs.load();
  }

  loadBuildings(): void {
    this.applyOptions.getBuildings(this.studentInstitutionId).subscribe({
      next: (buildings) => {
        this.allBuildings = buildings;
        this.buildings = buildings;
        // Picks kept from before a refresh (#550): check them, and drop any no longer on offer.
        const kept = this.selectedIds.filter((id) => buildings.some((b) => b.id === id));
        if (this.selectedIds.length > 0) {
          this.onBuildingSelectionChanged(kept);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorService.showWarning(
          'Could not load available buildings. Please refresh the page.'
        );
      },
    });
  }

  /** Searches the buildings the student can apply to, not every building. */
  onBuildingSearch(query: string): void {
    this.buildings = searchBuildings(this.allBuildings, query);
    this.cdr.markForCheck();
  }

  loadStudentProfile(): void {
    this.loadError = null;
    this.isRetrying = true;

    this.studentService.getStudentProfile().subscribe({
      next: (profile) => {
        this.isRetrying = false;
        this.studentId = profile.id;
        this.studentInstitutionId = profile.institutionId || null;
        this.studentProfile = profile;
        this.draft.restore(this.applicationForm, profile, this.currentUser);

        if (profile.institutionId) {
          this.loadBuildings();
          this.loadInstitutionName(profile.institutionId);
        } else {
          this.errorService.showWarning(MISSING_INSTITUTION);
        }
        this.cdr.markForCheck();
      },
      error: (error) => {
        this.isRetrying = false;
        console.error('Error fetching student profile:', error);
        this.loadError = this.errorService.parseError(error);

        if (this.loadError.statusCode === 404) {
          this.errorService.showWarning('Please complete your profile first.');
          this.router.navigate(['/profile-setup']);
        }
        this.cdr.markForCheck();
      },
    });
  }

  private loadInstitutionName(institutionId: number): void {
    this.institutionService.getInstitutions().subscribe({
      next: (response) => {
        const match = contentOf(response).find((i) => String(i.id) === String(institutionId));
        if (match) {
          this.institutionName = match.name;
          this.cdr.markForCheck();
        }
      },
      error: (error) => {
        console.error('Error fetching institution:', error);
        this.errorService.showWarning('Could not load your institution details.');
      },
    });
  }

  retryLoadProfile(): void {
    this.loadStudentProfile();
  }

  onSubmit() {
    // Clear previous errors
    this.submitError = null;

    const studentId = this.studentId;
    if (!studentId) {
      this.errorService.showWarning(
        'Student profile not found. Please complete your profile first.'
      );
      this.router.navigate(['/profile-setup']);
      return;
    }

    // GH-153: the backend refuses an application from an unverified address with a 403. Caught
    // here so the student is sent somewhere they can act. The backend gate is the real
    // enforcement; this only saves the wasted trip.
    if (this.currentUser && this.currentUser.emailVerified !== true) {
      this.draft.whenVerified(() => {
        this.currentUser = this.authService.currentUserValue;
        this.saveApplication(studentId);
      });
      return;
    }

    this.saveApplication(studentId);
  }

  private saveApplication(studentId: number): void {
    this.draft.save({
      form: this.applicationForm,
      user: this.currentUser,
      profile: this.studentProfile,
      studentId,
      institutionName: this.institutionName,
      preferredBuildingIds: this.selectedIds,
    });
  }

  onBuildingSelectionChanged(buildingIds: number[]): void {
    this.applicationForm.patchValue({ preferredBuildingIds: buildingIds });
    this.companyChecks.select(buildingIds, this.allBuildings, this.studentInstitutionId);
    this.docs.followPicks(buildingIds, this.allBuildings);
  }

  onIntakeChosen(companyId: number, intakeId: number): void {
    this.companyChecks.chooseIntake(companyId, intakeId);
  }

  /** Removes every building of the company from the picks. */
  removeCompany(check: CompanyCheck): void {
    this.onBuildingSelectionChanged(
      this.selectedIds.filter((id) => !check.buildingIds.includes(id))
    );
  }

  dismissError(): void {
    this.submitError = null;
  }

  retrySubmit(): void {
    this.onSubmit();
  }
}
