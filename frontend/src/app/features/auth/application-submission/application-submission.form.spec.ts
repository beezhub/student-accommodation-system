import { FormBuilder } from '@angular/forms';
import { StudentResponse } from '../../../core/models/student.model';
import { BuildingResponse } from '../../../core/services/building.service';
import {
  answersToKeep,
  createApplicationForm,
  profileAnswers,
  searchBuildings,
  wizardStep,
} from './application-submission.form';

describe('application-submission.form', () => {
  describe('createApplicationForm', () => {
    it('createApplicationForm_empty_isInvalidUntilTheTermsAreAccepted', () => {
      const form = createApplicationForm(new FormBuilder());
      form.patchValue({
        studentNumber: 'S1',
        phoneNumber: '0821234567',
        dateOfBirth: new Date(2000, 4, 14),
        gender: 'Female',
        courseName: 'BSc',
      });

      expect(form.valid).toBeFalse();
      form.patchValue({ termsAccepted: true });
      expect(form.valid).toBeTrue();
    });

    it('createApplicationForm_shortPhoneNumber_isInvalid', () => {
      const form = createApplicationForm(new FormBuilder());
      form.patchValue({ phoneNumber: '082' });

      expect(form.get('phoneNumber')?.hasError('pattern')).toBeTrue();
    });
  });

  describe('profileAnswers', () => {
    it('profileAnswers_fullProfile_fillsEveryDeferredField', () => {
      const answers = profileAnswers({
        studentNumber: 'S1',
        phoneNumber: '0821234567',
        dateOfBirth: '2000-05-14',
        gender: 'FEMALE',
        specialRequirements: 'Ground floor',
      } as StudentResponse);

      expect(answers).toEqual({
        studentNumber: 'S1',
        phoneNumber: '0821234567',
        dateOfBirth: new Date(2000, 4, 14),
        gender: 'Female',
        specialRequirements: 'Ground floor',
      });
    });

    it('profileAnswers_emptyProfile_leavesEveryFieldOut', () => {
      expect(profileAnswers({} as StudentResponse)).toEqual({});
    });
  });

  describe('answersToKeep', () => {
    it('answersToKeep_emptyForm_usesEmptyValues', () => {
      expect(answersToKeep({})).toEqual({
        studentNumber: '',
        phoneNumber: '',
        dateOfBirth: null,
        gender: '',
        courseName: '',
        requiresAccessibility: false,
        preferredBuildingIds: [],
        specialRequirements: '',
      });
    });

    it('answersToKeep_dateOfBirthNotADate_isLeftOut', () => {
      expect(answersToKeep({ dateOfBirth: 'yesterday' }).dateOfBirth).toBeNull();
    });
  });

  describe('searchBuildings', () => {
    const buildings = [
      { id: 1, name: 'Liesbeek House', address: 'Main Road', companyName: 'Acme' },
      { id: 2, name: 'Mat Hall', address: 'Long Street', companyName: 'Other' },
    ] as BuildingResponse[];

    it('searchBuildings_query_matchesNameAddressOrCompany', () => {
      expect(searchBuildings(buildings, ' MAT ').map((b) => b.id)).toEqual([2]);
      expect(searchBuildings(buildings, 'main').map((b) => b.id)).toEqual([1]);
      expect(searchBuildings(buildings, 'acme').map((b) => b.id)).toEqual([1]);
    });

    it('searchBuildings_blankQuery_returnsEveryBuilding', () => {
      expect(searchBuildings(buildings, '  ')).toBe(buildings);
    });
  });

  describe('wizardStep', () => {
    const context = {
      studentId: 7,
      institutionId: 1,
      yearOfStudyId: 2,
      institutionName: 'UCT',
      preferredBuildingIds: [5],
      intakeIds: { 3: 11 },
    };
    const fields = {
      studentNumber: 'S1',
      phoneNumber: '0821234567',
      dateOfBirth: new Date(2000, 4, 14),
      gender: 'Female',
      courseName: 'BSc',
    };

    it('wizardStep_optionalFieldsEmpty_sendsFalseAndNull', () => {
      const step = wizardStep(
        { ...fields, requiresAccessibility: null, specialRequirements: '' },
        context
      );

      expect(step).toEqual({
        ...context,
        ...fields,
        requiresAccessibility: false,
        specialRequirements: null,
      });
    });

    it('wizardStep_optionalFieldsGiven_sendsThem', () => {
      const step = wizardStep(
        { ...fields, requiresAccessibility: true, specialRequirements: 'Ground floor' },
        context
      );

      expect(step.requiresAccessibility).toBeTrue();
      expect(step.specialRequirements).toBe('Ground floor');
    });
  });
});
