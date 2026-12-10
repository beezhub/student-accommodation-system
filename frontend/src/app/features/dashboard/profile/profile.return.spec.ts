import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ProfileComponent } from './profile.component';
import { AuthService } from '../../../core/services/auth.service';
import { ErrorHandlingService } from '../../../core/services/error-handling.service';
import { InstitutionService } from '../../../core/services/institution.service';
import { StudentService } from '../../../core/services/student.service';
import { YearOfStudyService } from '../../../core/services/year-of-study.service';

/** #592: the application form sends a student here to add missing details, then takes them back. */
describe('ProfileComponent opened from the application form', () => {
  const profile = {
    id: 7,
    firstName: 'Ann',
    lastName: 'Lee',
    email: 'ann@example.com',
    phoneNumber: '0821234567',
    studentNumber: 'S1',
    institutionId: 1,
    yearOfStudyId: 2,
    dateOfBirth: '2000-05-14',
  };
  let updateStudentProfile: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;

  function open(returnUrl?: string): ProfileComponent {
    updateStudentProfile = jasmine.createSpy('updateStudentProfile').and.returnValue(of(profile));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) },
          },
        },
        { provide: AuthService, useValue: { currentUserValue: { id: '1' } } },
        { provide: InstitutionService, useValue: { getInstitutions: () => of([]) } },
        { provide: YearOfStudyService, useValue: { getYearsOfStudy: () => of([]) } },
        {
          provide: StudentService,
          useValue: { getStudentProfile: () => of(profile), updateStudentProfile },
        },
      ],
    });
    navigateByUrl = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const errors = TestBed.inject(ErrorHandlingService);
    spyOn(errors, 'showSuccess');
    spyOn(errors, 'showErrorSnackbar');
    const component = TestBed.createComponent(ProfileComponent).componentInstance;
    component.ngOnInit();
    return component;
  }

  it('ngOnInit_returnUrl_opensReadyToEdit', () => {
    expect(open('/applications/new').isEditing).toBeTrue();
  });

  it('ngOnInit_noReturnUrl_opensReadOnly', () => {
    expect(open().isEditing).toBeFalse();
  });

  it('onSubmit_returnUrl_goesBackAfterSaving', () => {
    open('/applications/new').onSubmit();

    expect(navigateByUrl).toHaveBeenCalledOnceWith('/applications/new');
  });

  it('onSubmit_noReturnUrl_stays', () => {
    open().onSubmit();

    expect(updateStudentProfile).toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('onSubmit_returnUrlOutsideTheApp_stays', () => {
    open('//evil.example').onSubmit();

    expect(updateStudentProfile).toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('onSubmit_saveFails_stays', () => {
    const component = open('/applications/new');
    updateStudentProfile.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    component.onSubmit();

    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
