import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { StudentResponse } from '../../../core/models/student.model';
import { User } from '../../../core/models/user.model';
import { ApplicationStep4AnswersService } from '../../../core/services/application-step4-answers.service';
import { ApplicationWizardService } from '../../../core/services/application-wizard.service';
import { AuthService } from '../../../core/services/auth.service';
import { ErrorHandlingService, ParsedError } from '../../../core/services/error-handling.service';
import { describeSubmitted } from '../../../core/utils/apply-wording';
import { CompanyChecksStore } from '../../dashboard/applications/new-application/company-checks.store';
import {
  MISSING_INSTITUTION,
  answersToKeep,
  profileAnswers,
  wizardStep,
} from './application-submission.form';

/** What step 4 has gathered when the student presses Continue to Review. */
export interface ApplicationDraft {
  form: FormGroup;
  user: User | null;
  profile: StudentResponse | null;
  studentId: number;
  institutionName: string;
  preferredBuildingIds: number[];
}

/**
 * Step 4's answers from the first keystroke until the server has them: kept across a refresh,
 * checked, and saved once the email address is verified. Provided by the component, next to the
 * CompanyChecksStore it reads and reloads.
 */
@Injectable()
export class ApplicationDraftStore {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly errorService = inject(ErrorHandlingService);
  private readonly wizardService = inject(ApplicationWizardService);
  private readonly answersService = inject(ApplicationStep4AnswersService);
  private readonly companyChecks = inject(CompanyChecksStore);
  private readonly destroyRef = inject(DestroyRef);
  private keepingAnswers = false;

  readonly submitting = signal(false);
  readonly error = signal<ParsedError | null>(null);

  /**
   * Pre-populates the deferred profile fields the student already has, then what the student
   * typed before a refresh, which wins over the saved profile (#550). From then on the answers
   * are kept.
   */
  restore(form: FormGroup, profile: StudentResponse, user: User | null): void {
    // Read before the profile is patched in: patching starts keeping answers, and would
    // otherwise overwrite what the student typed before a refresh (#550).
    const kept = user ? this.answersService.load(user.id) : null;
    const answers = { ...profileAnswers(profile), ...kept };
    if (Object.keys(answers).length > 0) {
      form.patchValue(answers);
    }
    this.keepAnswers(form, user?.id);
  }

  /**
   * The stored user only learns about a link opened in this browser, so a student who verified
   * on their phone still looks unverified here. Ask the server before sending them away, or they
   * are sent to the verify page on every click and the application is never saved.
   */
  whenVerified(verified: () => void): void {
    this.submitting.set(true);
    this.authService.refreshCurrentUser().subscribe({
      next: (user) => {
        this.submitting.set(false);
        if (user.emailVerified === true) {
          verified();
          return;
        }
        this.errorService.showWarning(
          'Confirm your email address before submitting an application.'
        );
        // Answers are kept by answersService, so coming back here loses nothing (#550).
        this.router.navigate(['/email-verification-required'], {
          queryParams: { returnUrl: '/application-submission' },
        });
      },
      error: (error) => {
        this.submitting.set(false);
        this.error.set(this.errorService.parseError(error));
      },
    });
  }

  save(draft: ApplicationDraft): void {
    const { form, user, profile } = draft;
    if (!form.valid) {
      form.markAllAsTouched();
      this.errorService.showWarning('Please fill in all required fields correctly');
      return;
    }

    const institutionId = profile?.institutionId;
    const yearOfStudyId = profile?.yearOfStudyId;
    if (!user || institutionId == null || yearOfStudyId == null) {
      this.errorService.showWarning(MISSING_INSTITUTION);
      return;
    }

    if (!this.companyChecks.allReady) {
      this.errorService.showWarning(
        'Please pick a building and resolve the notes on each company.'
      );
      return;
    }

    // #538: save the profile and create the application here, so nothing the student entered
    // lives only in this browser. The review page shows what the server saved.
    this.submitting.set(true);
    this.wizardService
      .submit(
        user,
        wizardStep(form.value, {
          studentId: draft.studentId,
          institutionId,
          yearOfStudyId,
          institutionName: draft.institutionName || 'Not specified',
          preferredBuildingIds: draft.preferredBuildingIds,
          intakeIds: this.companyChecks.intakeIds,
        })
      )
      .subscribe({
        next: (created) => {
          this.submitting.set(false);
          this.answersService.clear(user.id);
          this.errorService.showSuccess(describeSubmitted(created));
          this.router.navigate(['/application-review'], {
            queryParams: { ids: created.map((a) => a.id).join(',') },
          });
        },
        error: (error) => {
          this.submitting.set(false);
          const parsed = this.errorService.parseError(error);
          this.error.set(parsed);
          if (parsed.type !== 'validation') {
            this.errorService.showErrorSnackbar(parsed);
          }
          // A window may have closed meanwhile, so show what each company can take now.
          this.companyChecks.reload();
        },
      });
  }

  /**
   * Keeps step 4's answers in this tab until the application is created, so a refresh does not
   * empty the form (#550). The confirmation is left out: the student confirms again.
   */
  private keepAnswers(form: FormGroup, userId: string | undefined): void {
    if (this.keepingAnswers || userId == null) {
      return;
    }
    this.keepingAnswers = true;
    form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.answersService.save(userId, answersToKeep(form.getRawValue())));
  }
}
