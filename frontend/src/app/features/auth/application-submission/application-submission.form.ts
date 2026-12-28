import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { StudentResponse } from '../../../core/models/student.model';
import { BuildingResponse } from '../../../core/services/building.service';
import { Step4Answers } from '../../../core/services/application-step4-answers.service';
import { WizardStep4 } from '../../../core/services/application-wizard.service';
import { parseLocalDate } from '../../../core/utils/local-date';
import { normalizeGender } from '../../../core/utils/gender';

export const MISSING_INSTITUTION =
  'Your profile is missing institution details. Please complete profile setup first.';

/** The raw value of the step 4 form, as far as the helpers here read it. */
export interface Step4FormValue {
  studentNumber?: string | null;
  phoneNumber?: string | null;
  dateOfBirth?: unknown;
  gender?: string | null;
  courseName?: string | null;
  requiresAccessibility?: boolean | null;
  preferredBuildingIds?: number[] | null;
  specialRequirements?: string | null;
}

/** Step 4's form: the profile fields deferred from profile setup, then the application. */
export function createApplicationForm(fb: FormBuilder): FormGroup {
  return fb.group({
    // Deferred profile fields
    studentNumber: ['', Validators.required],
    phoneNumber: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
    dateOfBirth: ['', Validators.required],
    gender: ['', Validators.required],
    // Application fields
    requiresAccessibility: [false],
    preferredBuildingIds: [[]],
    specialRequirements: [''],
    courseName: ['', Validators.required],
    // On this step rather than the review page, because Continue to Review submits (#538)
    termsAccepted: [false, Validators.requiredTrue],
  });
}

/** The deferred profile fields the student already has, to pre-populate the form with. */
export function profileAnswers(profile: StudentResponse): Partial<Step4Answers> {
  const answers: Partial<Step4Answers> = {};
  if (profile.studentNumber) {
    answers.studentNumber = profile.studentNumber;
  }
  if (profile.phoneNumber) {
    answers.phoneNumber = profile.phoneNumber;
  }
  if (profile.dateOfBirth) {
    answers.dateOfBirth = parseLocalDate(profile.dateOfBirth);
  }
  if (profile.gender) {
    answers.gender = normalizeGender(profile.gender);
  }
  if (profile.specialRequirements) {
    answers.specialRequirements = profile.specialRequirements;
  }
  return answers;
}

/** What step 4 keeps across a refresh (#550). The confirmation is left out. */
export function answersToKeep(v: Step4FormValue): Step4Answers {
  return {
    studentNumber: v.studentNumber ?? '',
    phoneNumber: v.phoneNumber ?? '',
    dateOfBirth: v.dateOfBirth instanceof Date ? v.dateOfBirth : null,
    gender: v.gender ?? '',
    courseName: v.courseName ?? '',
    requiresAccessibility: !!v.requiresAccessibility,
    preferredBuildingIds: v.preferredBuildingIds ?? [],
    specialRequirements: v.specialRequirements ?? '',
  };
}

/** Searches the buildings the student can apply to, not every building. */
export function searchBuildings(buildings: BuildingResponse[], query: string): BuildingResponse[] {
  const q = query.trim().toLowerCase();
  return !q
    ? buildings
    : buildings.filter((b) =>
        [b.name, b.address, b.companyName].some((field) => field?.toLowerCase().includes(q))
      );
}

/** The fields of the step 4 form that the wizard sends, as the form holds them once valid. */
export interface Step4FormFields {
  studentNumber: string;
  phoneNumber: string;
  dateOfBirth: Date | string;
  gender: string;
  courseName: string;
  requiresAccessibility?: boolean | null;
  specialRequirements?: string | null;
}

type Step4Context = Pick<
  WizardStep4,
  | 'studentId'
  | 'institutionId'
  | 'yearOfStudyId'
  | 'institutionName'
  | 'preferredBuildingIds'
  | 'intakeIds'
>;

/** What the wizard saves: the form's fields with the profile and picks they belong to. */
export function wizardStep(v: Step4FormFields, context: Step4Context): WizardStep4 {
  return {
    studentId: context.studentId,
    institutionId: context.institutionId,
    yearOfStudyId: context.yearOfStudyId,
    institutionName: context.institutionName,
    studentNumber: v.studentNumber,
    phoneNumber: v.phoneNumber,
    dateOfBirth: v.dateOfBirth,
    gender: v.gender,
    courseName: v.courseName,
    requiresAccessibility: v.requiresAccessibility || false,
    preferredBuildingIds: context.preferredBuildingIds,
    intakeIds: context.intakeIds,
    specialRequirements: v.specialRequirements || null,
  };
}
