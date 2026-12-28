import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { StudentProfile } from '../../../core/models/student-profile';
import { StudentRequest } from '../../../core/models/student.model';
import { parseLocalDate, toLocalDateString } from '../../../core/utils/local-date';

/** The profile form's value, as far as {@link studentRequestOf} reads it. */
export interface ProfileFormValue {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  studentNumber: string;
  institutionId: string | number;
  yearOfStudyId: string | number;
  dateOfBirth: Date | string;
  gender?: string | null;
  specialRequirements?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelationship?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactEmail?: string | null;
}

export function createProfileForm(fb: FormBuilder): FormGroup {
  return fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    phoneNumber: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
    studentNumber: ['', Validators.required],
    institutionId: ['', Validators.required],
    yearOfStudyId: ['', Validators.required],
    dateOfBirth: ['', Validators.required],
    gender: [''],
    specialRequirements: [''],
    // GH-239. Not `Validators.required` here, unlike profile-setup: this screen has to be
    // editable by students who created their profile before the field existed, and marking the
    // whole form invalid would lock them out of changing anything else. The backend's
    // submitApplication gate is what makes it required.
    emergencyContactName: ['', [Validators.maxLength(150)]],
    emergencyContactRelationship: ['', [Validators.maxLength(50)]],
    emergencyContactPhone: ['', [Validators.pattern(/^$|^\+?[0-9 ()\-]{7,20}$/)]],
    emergencyContactEmail: ['', [Validators.email]],
  });
}

/** The form values for a saved profile, with the date of birth as a Date for the datepicker. */
export function profileFormValueOf(profile: StudentProfile) {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    phoneNumber: profile.phoneNumber,
    studentNumber: profile.studentNumber,
    institutionId: profile.institutionId,
    yearOfStudyId: profile.yearOfStudyId,
    dateOfBirth: profile.dateOfBirth ? parseLocalDate(profile.dateOfBirth) : null,
    gender: profile.gender || '',
    specialRequirements: profile.specialRequirements || '',
    emergencyContactName: profile.emergencyContactName || '',
    emergencyContactRelationship: profile.emergencyContactRelationship || '',
    emergencyContactPhone: profile.emergencyContactPhone || '',
    emergencyContactEmail: profile.emergencyContactEmail || '',
  };
}

/** The update request for what the form holds. */
export function studentRequestOf(formValue: ProfileFormValue): StudentRequest {
  return {
    firstName: formValue.firstName,
    lastName: formValue.lastName,
    email: formValue.email,
    phoneNumber: formValue.phoneNumber,
    studentNumber: formValue.studentNumber,
    institutionId: Number(formValue.institutionId),
    yearOfStudyId: Number(formValue.yearOfStudyId),
    dateOfBirth: toLocalDateString(formValue.dateOfBirth),
    gender: formValue.gender || undefined,
    specialRequirements: formValue.specialRequirements || undefined,
    // Sent as '' rather than undefined when cleared: the backend reads null as "not sent,
    // leave alone" and an empty string as "remove it". This is someone else's data, so it
    // has to be withdrawable (GH-239).
    emergencyContactName: formValue.emergencyContactName ?? '',
    emergencyContactRelationship: formValue.emergencyContactRelationship ?? '',
    emergencyContactPhone: formValue.emergencyContactPhone ?? '',
    emergencyContactEmail: formValue.emergencyContactEmail ?? '',
  };
}

/** The name of the item with this id: 'Loading...' until the list arrives, 'Not found' after. */
export function nameById<T extends { id: unknown }>(
  items: readonly T[] | null | undefined,
  id: string,
  nameOf: (item: T) => string
): string {
  if (!id || !items || items.length === 0) {
    return 'Loading...';
  }
  const item = items.find((i) => String(i.id) === String(id));
  return item ? nameOf(item) : 'Not found';
}

export function formatDateForDisplay(date: Date | string | null): string {
  if (!date) return 'Not specified';
  const dateObj = date instanceof Date ? date : parseLocalDate(date);
  if (isNaN(dateObj.getTime())) return 'Invalid date';
  return dateObj.toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' });
}
