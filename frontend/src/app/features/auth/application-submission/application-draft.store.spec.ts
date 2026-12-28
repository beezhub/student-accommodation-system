import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { StudentResponse } from '../../../core/models/student.model';
import { User } from '../../../core/models/user.model';
import { ApplicationStep4AnswersService } from '../../../core/services/application-step4-answers.service';
import { ApplicationWizardService } from '../../../core/services/application-wizard.service';
import { ApplyOptionsService } from '../../../core/services/apply-options.service';
import { AuthService } from '../../../core/services/auth.service';
import { ErrorHandlingService } from '../../../core/services/error-handling.service';
import { CompanyChecksStore } from '../../dashboard/applications/new-application/company-checks.store';
import { ApplicationDraftStore } from './application-draft.store';
import { createApplicationForm } from './application-submission.form';

describe('ApplicationDraftStore', () => {
  const student = { id: '9', emailVerified: true } as User;

  let answers: jasmine.SpyObj<ApplicationStep4AnswersService>;
  let wizardService: jasmine.SpyObj<ApplicationWizardService>;
  let showWarning: jasmine.Spy;
  let store: ApplicationDraftStore;

  beforeEach(() => {
    answers = jasmine.createSpyObj('ApplicationStep4AnswersService', ['load', 'save', 'clear']);
    answers.load.and.returnValue(null);
    wizardService = jasmine.createSpyObj('ApplicationWizardService', ['submit']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        ApplicationDraftStore,
        CompanyChecksStore,
        { provide: ApplicationStep4AnswersService, useValue: answers },
        { provide: ApplicationWizardService, useValue: wizardService },
        { provide: ApplyOptionsService, useValue: {} },
        { provide: AuthService, useValue: {} },
      ],
    });
    showWarning = spyOn(TestBed.inject(ErrorHandlingService), 'showWarning');
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    store = TestBed.inject(ApplicationDraftStore);
  });

  it('restore_keptAnswers_winOverTheProfileAndAreKeptFromThen', () => {
    answers.load.and.returnValue({ studentNumber: 'S9' });
    const form = createApplicationForm(new FormBuilder());

    store.restore(
      form,
      { studentNumber: 'S1', phoneNumber: '0821234567' } as StudentResponse,
      student
    );
    form.patchValue({ courseName: 'BSc' });

    expect(form.value.studentNumber).toBe('S9');
    expect(form.value.phoneNumber).toBe('0821234567');
    expect(answers.save).toHaveBeenCalledWith(
      '9',
      jasmine.objectContaining({ studentNumber: 'S9', courseName: 'BSc' })
    );
  });

  it('restore_twice_keepsTheAnswersOnce', () => {
    const form = createApplicationForm(new FormBuilder());

    store.restore(form, {} as StudentResponse, student);
    store.restore(form, {} as StudentResponse, student);
    form.patchValue({ courseName: 'BSc' });

    expect(answers.save).toHaveBeenCalledTimes(1);
  });

  it('restore_noUser_keepsNothing', () => {
    const form = createApplicationForm(new FormBuilder());

    store.restore(form, {} as StudentResponse, null);
    form.patchValue({ courseName: 'BSc' });

    expect(answers.load).not.toHaveBeenCalled();
    expect(answers.save).not.toHaveBeenCalled();
  });

  it('save_noCompanyPicked_warnsAndDoesNotSubmit', () => {
    const form = createApplicationForm(new FormBuilder());
    form.patchValue({
      studentNumber: 'S1',
      phoneNumber: '0821234567',
      dateOfBirth: new Date(2000, 4, 14),
      gender: 'Female',
      courseName: 'BSc',
      termsAccepted: true,
    });

    store.save({
      form,
      user: student,
      profile: { institutionId: 1, yearOfStudyId: 2 } as StudentResponse,
      studentId: 7,
      institutionName: 'UCT',
      preferredBuildingIds: [],
    });

    expect(showWarning).toHaveBeenCalledWith(
      'Please pick a building and resolve the notes on each company.'
    );
    expect(wizardService.submit).not.toHaveBeenCalled();
    expect(store.submitting()).toBeFalse();
  });

  it('save_noInstitutionName_sendsNotSpecified', () => {
    const checks = TestBed.inject(CompanyChecksStore);
    spyOnProperty(checks, 'allReady').and.returnValue(true);
    spyOnProperty(checks, 'intakeIds').and.returnValue({ 3: 11 });
    wizardService.submit.and.returnValue(of([]));
    const form = createApplicationForm(new FormBuilder());
    form.patchValue({
      studentNumber: 'S1',
      phoneNumber: '0821234567',
      dateOfBirth: new Date(2000, 4, 14),
      gender: 'Female',
      courseName: 'BSc',
      termsAccepted: true,
    });

    store.save({
      form,
      user: student,
      profile: { institutionId: 1, yearOfStudyId: 2 } as StudentResponse,
      studentId: 7,
      institutionName: '',
      preferredBuildingIds: [5],
    });

    const step = wizardService.submit.calls.mostRecent().args[1];
    expect(step.institutionName).toBe('Not specified');
    expect(step.intakeIds).toEqual({ 3: 11 });
    expect(answers.clear).toHaveBeenCalledWith('9');
  });
});
