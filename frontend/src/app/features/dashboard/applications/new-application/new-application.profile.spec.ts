import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { NewApplicationComponent } from './new-application.component';
import { ApplyOptionsService } from '../../../../core/services/apply-options.service';
import { AuthService } from '../../../../core/services/auth.service';
import { InstitutionService } from '../../../../core/services/institution.service';
import { StudentService } from '../../../../core/services/student.service';

/** #592: the server refused an incomplete profile only after the whole form was filled in. */
describe('NewApplicationComponent with an incomplete profile', () => {
  const complete = {
    id: 7,
    institutionId: 1,
    studentNumber: 'S1',
    phoneNumber: '0821234567',
    dateOfBirth: '2000-05-14',
    gender: 'Female',
    emergencyContactName: 'Thandi',
    emergencyContactPhone: '0827654321',
  };

  function open(profile: object): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: { currentUserValue: { id: '1' } } },
        {
          provide: ApplyOptionsService,
          useValue: { getBuildings: () => of([]), getOptions: () => of() },
        },
        { provide: InstitutionService, useValue: { getInstitutions: () => of([]) } },
        { provide: StudentService, useValue: { getStudentProfile: () => of(profile) } },
      ],
    });
    const fixture: ComponentFixture<NewApplicationComponent> =
      TestBed.createComponent(NewApplicationComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('open_detailsMissing_listsThemInsteadOfTheForm', () => {
    const page = open({ ...complete, phoneNumber: null, emergencyContactName: ' ' });

    const items = Array.from(page.querySelectorAll('.profile-prompt li'));
    expect(items.map((li) => li.textContent?.trim())).toEqual([
      'Phone number',
      'Emergency contact name',
    ]);
    expect(page.querySelector('form')).toBeNull();
  });

  it('open_detailsMissing_linksToTheProfileAndBack', () => {
    const page = open({ ...complete, gender: null });

    expect(page.querySelector('.profile-prompt a')?.getAttribute('href')).toBe(
      '/profile?returnUrl=%2Fapplications%2Fnew'
    );
  });

  it('open_profileComplete_showsTheForm', () => {
    const page = open(complete);

    expect(page.querySelector('.profile-prompt')).toBeNull();
    expect(page.querySelector('form')).not.toBeNull();
  });
});
