import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ApplicationSubmissionComponent } from './application-submission.component';
import { ApplicationService } from '../../../core/services/application.service';
import { ApplicationStep4AnswersService } from '../../../core/services/application-step4-answers.service';
import { ApplyOptionsService } from '../../../core/services/apply-options.service';
import { AuthService } from '../../../core/services/auth.service';
import { DocumentService } from '../../../core/services/document.service';
import { DocumentTypeService } from '../../../core/services/document-type.service';
import { ErrorHandlingService } from '../../../core/services/error-handling.service';
import { InstitutionService } from '../../../core/services/institution.service';
import { StudentService } from '../../../core/services/student.service';
import { CompanyCheckPanelComponent } from '../../dashboard/applications/new-application/company-check-panel/company-check-panel.component';

/**
 * #591: the server picks the intake only when a company has one open. With two, the wizard sent
 * none and could not ask, so every submit came back 409.
 */
describe('ApplicationSubmissionComponent choosing an intake', () => {
  const building = { id: 5, name: 'Liesbeek House', tenantId: 3, companyName: 'Acme' };
  const intake = (intakeId: number) => ({
    intakeId,
    intakeName: `Intake ${intakeId}`,
    academicYearId: 1,
    academicYearName: '2027',
    stayStartDate: '2027-02-01',
    stayEndDate: '2027-11-30',
    applicationOpenDate: '2026-11-01',
    applicationCloseDate: '2027-01-31',
  });
  const optionsWith = (...intakeIds: number[]) => ({
    companyId: 3,
    companyName: 'Acme',
    openIntakes: intakeIds.map(intake),
    existingApplications: [],
    nextIntake: null,
    missingDocuments: [],
  });

  let getOptions: jasmine.Spy;
  let createApplication: jasmine.Spy;
  let fixture: ComponentFixture<ApplicationSubmissionComponent>;

  beforeEach(() => {
    sessionStorage.clear();
    getOptions = jasmine.createSpy('getOptions').and.returnValue(of(optionsWith(11, 12)));
    createApplication = jasmine.createSpy('createApplication').and.returnValue(of([{ id: 42 }]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: AuthService,
          useValue: { currentUserValue: { id: '9', emailVerified: true } },
        },
        {
          provide: ApplicationService,
          useValue: { hasActiveApplication: () => of(false), createApplication },
        },
        {
          provide: ApplyOptionsService,
          useValue: { getBuildings: () => of([building]), getOptions },
        },
        { provide: DocumentService, useValue: { getUploadedDocuments: () => of([]) } },
        { provide: DocumentTypeService, useValue: { getRequiredDocumentTypes: () => of([]) } },
        {
          provide: InstitutionService,
          useValue: { getInstitutions: () => of([{ id: 1, name: 'UCT' }]) },
        },
        {
          provide: StudentService,
          useValue: {
            getStudentProfile: () => of({ id: 7, institutionId: 1, yearOfStudyId: 2 }),
            updateStudentProfile: () => of({}),
          },
        },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const errors = TestBed.inject(ErrorHandlingService);
    spyOn(errors, 'showWarning');
    spyOn(errors, 'showSuccess');
    spyOn(errors, 'showErrorSnackbar');
  });

  afterEach(() => sessionStorage.clear());

  function open(): void {
    fixture = TestBed.createComponent(ApplicationSubmissionComponent);
    fixture.detectChanges();
  }

  function fillIn(buildingIds: number[]): void {
    fixture.componentInstance.applicationForm.patchValue({
      termsAccepted: true,
      studentNumber: 'S1',
      phoneNumber: '0821234567',
      dateOfBirth: new Date(2000, 4, 14),
      gender: 'Female',
      courseName: 'BSc',
    });
    fixture.componentInstance.onBuildingSelectionChanged(buildingIds);
    fixture.detectChanges();
  }

  const panel = () => fixture.debugElement.query(By.directive(CompanyCheckPanelComponent));
  const submitButton = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.submit-btn')!;
  const sent = () => createApplication.calls.mostRecent().args[0];

  it('onSubmit_severalOpenIntakes_sendsTheOneChosen', () => {
    open();
    fillIn([5]);
    expect(panel()).withContext('intake picker').not.toBeNull();
    expect(submitButton().disabled).withContext('before choosing').toBeTrue();

    panel().triggerEventHandler('intakeChosen', 12);
    fixture.detectChanges();
    expect(submitButton().disabled).withContext('after choosing').toBeFalse();
    submitButton().click();

    expect(sent().intakeIds).toEqual({ 3: 12 });
    expect(sent().preferredBuildingIds).toEqual([5]);
  });

  it('onSubmit_severalOpenIntakesAndNoneChosen_doesNotSubmit', () => {
    open();
    fillIn([5]);

    fixture.componentInstance.onSubmit();

    expect(createApplication).not.toHaveBeenCalled();
  });

  it('onSubmit_oneOpenIntake_isChosenWithoutAsking', () => {
    getOptions.and.returnValue(of(optionsWith(11)));
    open();
    fillIn([5]);

    submitButton().click();

    expect(sent().intakeIds).toEqual({ 3: 11 });
  });

  it('onSubmit_noOpenIntake_doesNotSubmit', () => {
    getOptions.and.returnValue(of(optionsWith()));
    open();
    fillIn([5]);

    fixture.componentInstance.onSubmit();

    expect(submitButton().disabled).toBeTrue();
    expect(createApplication).not.toHaveBeenCalled();
  });

  it('onSubmit_noBuildingChosen_doesNotSubmit', () => {
    open();
    fillIn([]);

    fixture.componentInstance.onSubmit();

    expect(createApplication).not.toHaveBeenCalled();
  });

  it('removeCompany_clearsItsBuildings', () => {
    open();
    fillIn([5]);

    panel().triggerEventHandler('removeCompany', undefined);
    fixture.detectChanges();

    expect(fixture.componentInstance.applicationForm.value.preferredBuildingIds).toEqual([]);
    expect(panel()).toBeNull();
  });

  /** #550 brings the picked buildings back after a refresh, so their companies are checked too. */
  it('ngOnInit_buildingsKeptFromBeforeARefresh_checksTheirCompanies', () => {
    spyOn(TestBed.inject(ApplicationStep4AnswersService), 'load').and.returnValue({
      preferredBuildingIds: [5, 99],
    });

    open();
    fixture.detectChanges();

    expect(panel()).not.toBeNull();
    // 99 is no longer on offer, so it must not be sent without a company to check
    expect(fixture.componentInstance.applicationForm.value.preferredBuildingIds).toEqual([5]);
  });

  it('onSubmit_serverRefuses_checksTheCompanyAgain', () => {
    getOptions.and.returnValue(of(optionsWith(11)));
    createApplication.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { errors: ['Closed'] } }))
    );
    open();
    fillIn([5]);
    getOptions.calls.reset();

    submitButton().click();

    expect(getOptions).toHaveBeenCalledOnceWith(5, 1);
  });
});
