import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';

import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { YearOfStudyService } from '../../../core/services/year-of-study.service';
import { InstitutionService } from '../../../core/services/institution.service';
import { Institution } from '../../../core/models/institution.model';
import { YearOfStudy } from '../../../core/models/year-of-study.model';
import { StudentService } from '../../../core/services/student.service';
import { StudentProfile } from '../../../core/models/student-profile';
import { MaterialModule } from '../../../shared/material.module';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { ChangePasswordDialogComponent } from './change-password-dialog/change-password-dialog.component';
import { DeleteAccountDialogComponent } from './delete-account-dialog/delete-account-dialog.component';
import { ErrorHandlingService, ParsedError } from '../../../core/services/error-handling.service';
import { safeReturnUrl } from '../../../core/utils/safe-return-url';
import { GENDER_OPTIONS, normalizeGender } from '../../../core/utils/gender';
import { ErrorDisplayComponent } from '../../../shared/error-display/error-display.component';
import { User } from '../../../core/models/user.model';
import { contentOf } from '../../../core/models/page-response.model';
import {
  createProfileForm,
  formatDateForDisplay,
  nameById,
  profileFormValueOf,
  studentRequestOf,
} from './profile-form';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule, ReactiveFormsModule, MaterialModule, ErrorDisplayComponent],
})
export class ProfileComponent implements OnInit {
  readonly genderOptions = GENDER_OPTIONS;
  private readonly authService = inject(AuthService);
  private readonly studentService = inject(StudentService);
  private readonly institutionService = inject(InstitutionService);
  private readonly yearOfStudyService = inject(YearOfStudyService);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  /** The page that sent the student here to add details; they go back to it after saving (#592). */
  private readonly returnUrl = safeReturnUrl(
    inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl')
  );
  private readonly errorService = inject(ErrorHandlingService);
  private readonly cdr = inject(ChangeDetectorRef);

  currentUser: User | null = null;
  profileForm: FormGroup = createProfileForm(this.fb);
  isEditing = this.returnUrl !== null;
  isSaving = false;
  institutions: readonly Institution[] = [];
  yearsOfStudy: readonly YearOfStudy[] = [];
  studentProfile: StudentProfile | null = null;

  // Error state
  loadError: ParsedError | null = null;
  saveError: ParsedError | null = null;
  isRetrying = false;

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    this.loadInstitutions();
    this.loadYearsOfStudy();
    this.loadStudentProfile();
  }

  loadStudentProfile() {
    if (this.currentUser) {
      this.loadError = null;
      this.isRetrying = true;

      this.studentService.getStudentProfile().subscribe({
        next: (profile) => {
          this.isRetrying = false;
          this.studentProfile = {
            ...profile,
            institutionId: String(profile.institutionId),
            yearOfStudyId: String(profile.yearOfStudyId),
            // Anything other than male or female comes back empty, so the student picks
            // again (#539)
            gender: normalizeGender(profile.gender),
          };
          // The date of birth becomes a Date object for the datepicker
          this.profileForm.patchValue(profileFormValueOf(this.studentProfile));
          this.cdr.markForCheck();
        },
        error: (error) => {
          this.isRetrying = false;
          console.error('Error fetching student profile:', error);
          this.loadError = this.errorService.parseError(error);

          // This screen can only update a row, so without one it can never save (#465).
          // replaceUrl, so the back button does not land here and bounce straight forward again.
          if (this.loadError.statusCode === 404) {
            this.errorService.showWarning('Please complete your profile first.');
            this.router.navigate(['/profile-setup'], { replaceUrl: true });
          }
          this.cdr.markForCheck();
        },
      });
    }
  }

  retryLoadProfile(): void {
    this.loadStudentProfile();
    this.loadInstitutions();
    this.loadYearsOfStudy();
  }

  loadInstitutions() {
    this.institutionService.getInstitutions().subscribe({
      next: (response) => {
        // Handle both paginated and non-paginated responses
        this.institutions = contentOf(response);
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('Error loading institutions:', error);
        this.errorService.showWarning(
          'Could not load institutions. Some options may be unavailable.'
        );
        this.institutions = [];
        this.cdr.markForCheck();
      },
    });
  }

  loadYearsOfStudy() {
    this.yearOfStudyService.getYearsOfStudy().subscribe({
      next: (response) => {
        // Handle both paginated and non-paginated responses
        this.yearsOfStudy = contentOf(response);
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('Error loading years of study:', error);
        this.errorService.showWarning(
          'Could not load years of study. Some options may be unavailable.'
        );
        this.yearsOfStudy = [];
        this.cdr.markForCheck();
      },
    });
  }

  getInstitutionName(id: string): string {
    return nameById(this.institutions, id, (i) => i.name);
  }

  getYearOfStudyName(id: string): string {
    return nameById(this.yearsOfStudy, id, (y) => y.yearOfStudy);
  }

  formatDateForDisplay(date: Date | string | null): string {
    return formatDateForDisplay(date);
  }

  toggleEdit() {
    this.isEditing = !this.isEditing;
    if (!this.isEditing && this.studentProfile) {
      // Reset form to original values
      this.profileForm.patchValue(profileFormValueOf(this.studentProfile));
    }
  }

  onSubmit() {
    // Clear previous errors
    this.saveError = null;

    if (this.profileForm.valid && !this.isSaving) {
      this.isSaving = true;

      const updateRequest = studentRequestOf(this.profileForm.value);

      this.studentService.updateStudentProfile(updateRequest).subscribe({
        next: (response) => {
          this.isSaving = false;
          this.isEditing = false;

          // Update local profile
          this.studentProfile = {
            ...response,
            institutionId: String(response.institutionId),
            yearOfStudyId: String(response.yearOfStudyId),
          };

          // Update current user in auth service. Guarded: spreading a null user built an object
          // missing id, profileCompleted and userRole, which `any` accepted as a User (GH-158).
          if (this.currentUser) {
            this.currentUser = {
              ...this.currentUser,
              firstName: response.firstName,
              lastName: response.lastName,
              email: response.email,
            };
          }

          this.errorService.showSuccess('Profile updated successfully!');
          if (this.returnUrl) {
            this.router.navigateByUrl(this.returnUrl);
          }
          this.cdr.markForCheck();
        },
        error: (error) => {
          this.isSaving = false;
          console.error('Error updating profile:', error);
          this.saveError = this.errorService.parseError(error);

          // Don't show snackbar for validation errors - they'll see the inline error
          if (this.saveError.type !== 'validation') {
            this.errorService.showErrorSnackbar(this.saveError);
          }
          this.cdr.markForCheck();
        },
      });
    } else {
      // Mark all fields as touched to show validation errors
      Object.keys(this.profileForm.controls).forEach((key) => {
        this.profileForm.get(key)?.markAsTouched();
      });

      this.errorService.showWarning('Please fill in all required fields correctly');
    }
  }

  dismissSaveError(): void {
    this.saveError = null;
  }

  retrySave(): void {
    this.onSubmit();
  }

  openChangePasswordDialog() {
    const dialogRef = this.dialog.open(ChangePasswordDialogComponent, {
      width: '500px',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result === 'success') {
        // The backend blacklists the token this dialog just used to authenticate the change, so
        // the copy still held by the browser is already dead. Sign out and send the user back to
        // a fresh login instead of leaving them here to hit that dead token on the next request
        // (GH-291).
        this.authService.endSessionAfterPasswordChange();
        this.router.navigate(['/login'], { queryParams: { passwordChanged: 'true' } });
      }
    });
  }

  openDeleteAccountDialog() {
    const dialogRef = this.dialog.open(DeleteAccountDialogComponent, {
      width: '500px',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result === 'deleted') {
        this.errorService.showInfo('Account deleted successfully');
        // Logout and redirect to login
        this.authService.logout();
        this.router.navigate(['/login']);
      }
    });
  }
}
