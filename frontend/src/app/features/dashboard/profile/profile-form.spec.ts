import { FormBuilder } from '@angular/forms';
import { StudentProfile } from '../../../core/models/student-profile';
import {
  ProfileFormValue,
  createProfileForm,
  formatDateForDisplay,
  nameById,
  profileFormValueOf,
  studentRequestOf,
} from './profile-form';

describe('profile-form', () => {
  const profile: StudentProfile = {
    firstName: 'Thandi',
    lastName: 'Nkosi',
    email: 't@example.com',
    phoneNumber: '0821234567',
    studentNumber: 'S1',
    institutionId: '1',
    yearOfStudyId: '2',
    dateOfBirth: '2000-05-14',
  };

  it('createProfileForm_noEmergencyContact_isStillValid', () => {
    const form = createProfileForm(new FormBuilder());

    form.patchValue(profileFormValueOf(profile));

    expect(form.valid).toBeTrue();
  });

  it('createProfileForm_badEmergencyPhone_isInvalid', () => {
    const form = createProfileForm(new FormBuilder());
    form.patchValue({ ...profileFormValueOf(profile), emergencyContactPhone: 'call me' });

    expect(form.get('emergencyContactPhone')?.hasError('pattern')).toBeTrue();
  });

  it('profileFormValueOf_missingOptionalFields_areEmptyStrings', () => {
    const value = profileFormValueOf(profile);

    expect(value.dateOfBirth).toEqual(new Date(2000, 4, 14));
    expect(value.gender).toBe('');
    expect(value.specialRequirements).toBe('');
    expect(value.emergencyContactEmail).toBe('');
  });

  it('profileFormValueOf_noDateOfBirth_isNull', () => {
    expect(profileFormValueOf({ ...profile, dateOfBirth: '' }).dateOfBirth).toBeNull();
  });

  it('studentRequestOf_clearedFields_sendsUndefinedOrEmpty', () => {
    const formValue: ProfileFormValue = {
      ...profile,
      dateOfBirth: new Date(2000, 4, 14),
      gender: '',
      specialRequirements: '',
      emergencyContactName: null,
    };

    const request = studentRequestOf(formValue);

    expect(request.institutionId).toBe(1);
    expect(request.yearOfStudyId).toBe(2);
    expect(request.dateOfBirth).toBe('2000-05-14');
    expect(request.gender).toBeUndefined();
    expect(request.specialRequirements).toBeUndefined();
    expect(request.emergencyContactName).toBe('');
  });

  it('nameById_listNotLoaded_saysLoading', () => {
    expect(nameById([], '1', () => 'x')).toBe('Loading...');
    expect(nameById([{ id: 1 }], '', () => 'x')).toBe('Loading...');
  });

  it('nameById_idMatchesAsString_returnsTheName', () => {
    const items = [{ id: 1, name: 'UCT' }];

    expect(nameById(items, '1', (i) => i.name)).toBe('UCT');
    expect(nameById(items, '2', (i) => i.name)).toBe('Not found');
  });

  it('formatDateForDisplay_values_areReadable', () => {
    expect(formatDateForDisplay(null)).toBe('Not specified');
    expect(formatDateForDisplay('not a date')).toBe('Invalid date');
    expect(formatDateForDisplay(new Date(2000, 4, 14))).toContain('2000');
  });
});
