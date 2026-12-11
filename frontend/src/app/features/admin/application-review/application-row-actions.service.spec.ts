import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminService, ApplicationResponse } from '../../../core/services/admin.service';
import { ErrorHandlingService } from '../../../core/services/error-handling.service';
import { StagedAllocationService } from '../../../core/services/staged-allocation.service';
import { ApplicationRowActions } from './application-row-actions.service';

describe('ApplicationRowActions', () => {
  let actions: ApplicationRowActions;
  let adminService: jasmine.SpyObj<AdminService>;
  let errorService: ErrorHandlingService;
  let changed: jasmine.Spy;

  const app = { id: 7, studentId: 3, status: 'PENDING' } as ApplicationResponse;

  beforeEach(() => {
    adminService = jasmine.createSpyObj<AdminService>('AdminService', ['updateApplicationStatus']);
    TestBed.configureTestingModule({
      providers: [
        ApplicationRowActions,
        { provide: AdminService, useValue: adminService },
        { provide: StagedAllocationService, useValue: {} },
      ],
    });
    actions = TestBed.inject(ApplicationRowActions);
    errorService = TestBed.inject(ErrorHandlingService);
    changed = jasmine.createSpy('changed');
  });

  it('updateStatus_success_reportsAndAsksForAReload', () => {
    adminService.updateApplicationStatus.and.returnValue(of({} as ApplicationResponse));
    const success = spyOn(errorService, 'showSuccess');

    actions.updateStatus(app, 'APPROVED', changed);

    expect(adminService.updateApplicationStatus).toHaveBeenCalledOnceWith(7, 'APPROVED');
    expect(success).toHaveBeenCalledOnceWith('Application approved successfully');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('updateStatus_backendFails_showsTheErrorWithoutAReload', () => {
    adminService.updateApplicationStatus.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500 }))
    );
    const shown = spyOn(errorService, 'showErrorSnackbar');

    actions.updateStatus(app, 'APPROVED', changed);

    expect(shown).toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it('autoAllocate_wrongStatus_warnsAndDoesNothingElse', () => {
    const warning = spyOn(errorService, 'showWarning');

    actions.autoAllocate(app, changed);

    expect(warning).toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });
});
