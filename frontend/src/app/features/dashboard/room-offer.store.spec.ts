import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { ErrorHandlingService } from '../../core/services/error-handling.service';
import {
  RoomAllocationResponse,
  RoomAllocationService,
} from '../../core/services/room-allocation.service';
import { StudentService } from '../../core/services/student.service';
import { RoomOfferStore, toLocalIsoDateTime } from './room-offer.store';

describe('RoomOfferStore', () => {
  const allocation = {
    id: 7,
    roomNumber: '12',
    buildingName: 'Liesbeek',
  } as RoomAllocationResponse;
  const failure = (status: number) => throwError(() => new HttpErrorResponse({ status }));

  let dialog: jasmine.SpyObj<MatDialog>;
  let rooms: jasmine.SpyObj<RoomAllocationService>;
  let students: jasmine.SpyObj<StudentService>;
  let errors: jasmine.SpyObj<ErrorHandlingService>;
  let store: RoomOfferStore;

  const closeWith = (result: unknown) =>
    dialog.open.and.returnValue({ afterClosed: () => of(result) } as never);

  beforeEach(() => {
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    rooms = jasmine.createSpyObj<RoomAllocationService>('RoomAllocationService', [
      'getActiveAllocationByStudentId',
      'acceptOffer',
      'declineOffer',
    ]);
    students = jasmine.createSpyObj<StudentService>('StudentService', ['getStudentProfile']);
    errors = jasmine.createSpyObj<ErrorHandlingService>('ErrorHandlingService', [
      'showErrorSnackbar',
      'parseError',
    ]);
    spyOn(console, 'error');
    TestBed.configureTestingModule({
      providers: [
        RoomOfferStore,
        { provide: MatDialog, useValue: dialog },
        { provide: RoomAllocationService, useValue: rooms },
        { provide: StudentService, useValue: students },
        { provide: ErrorHandlingService, useValue: errors },
      ],
    });
    store = TestBed.inject(RoomOfferStore);
  });

  it('toLocalIsoDateTime_date_isTheEndOfThatLocalDay', () => {
    expect(toLocalIsoDateTime(new Date(2026, 0, 5))).toBe('2026-01-05T23:59:00');
  });

  it('activeAllocation_found_emitsIt', () => {
    students.getStudentProfile.and.returnValue(of({ id: 3 }) as never);
    rooms.getActiveAllocationByStudentId.and.returnValue(of(allocation));
    let result: RoomAllocationResponse | null | undefined;

    store.activeAllocation().subscribe((a) => (result = a));

    expect(rooms.getActiveAllocationByStudentId).toHaveBeenCalledWith(3);
    expect(result).toBe(allocation);
  });

  it('activeAllocation_none_emitsNull', () => {
    students.getStudentProfile.and.returnValue(of({ id: 3 }) as never);
    rooms.getActiveAllocationByStudentId.and.returnValue(failure(404));
    let result: RoomAllocationResponse | null | undefined;

    store.activeAllocation().subscribe((a) => (result = a));

    expect(result).toBeNull();
  });

  it('activeAllocation_profileFails_errors', () => {
    students.getStudentProfile.and.returnValue(failure(500));
    let failed = false;

    store.activeAllocation().subscribe({ error: () => (failed = true) });

    expect(failed).toBeTrue();
  });

  it('accept_dialogClosed_sendsNothing', () => {
    closeWith(undefined);

    store.accept(allocation).subscribe();

    expect(rooms.acceptOffer).not.toHaveBeenCalled();
    expect(store.processing()).toBeFalse();
  });

  it('accept_requestFails_reportsItAndStopsProcessing', () => {
    closeWith(new Date(2026, 0, 5));
    rooms.acceptOffer.and.returnValue(failure(500));
    const emitted = jasmine.createSpy('emitted');

    store.accept(allocation).subscribe(emitted);

    expect(rooms.acceptOffer).toHaveBeenCalledWith(7, '2026-01-05T23:59:00');
    expect(errors.showErrorSnackbar).toHaveBeenCalled();
    expect(emitted).not.toHaveBeenCalled();
    expect(store.processing()).toBeFalse();
  });

  it('decline_dialogGetsTheDeclineCount', () => {
    closeWith(undefined);

    store.decline({ ...allocation, previousDeclineCount: 2 }).subscribe();

    expect(dialog.open.calls.mostRecent().args[1]?.data).toEqual({
      previousDeclineCount: 2,
      roomNumber: '12',
      buildingName: 'Liesbeek',
    });
  });

  it('decline_accepted_emitsTheUpdatedAllocation', () => {
    closeWith({ reason: 'Too far' });
    const updated = { ...allocation, status: 'DECLINED' } as RoomAllocationResponse;
    rooms.declineOffer.and.returnValue(of(updated));
    const emitted = jasmine.createSpy('emitted');

    store.decline(allocation).subscribe(emitted);

    expect(emitted).toHaveBeenCalledWith(updated);
    expect(store.processing()).toBeFalse();
  });

  it('decline_maximumDeclinesReached_emitsNullSoTheApplicationReloads', () => {
    closeWith({ reason: 'Too far' });
    rooms.declineOffer.and.returnValue(failure(403));
    const emitted = jasmine.createSpy('emitted');

    store.decline(allocation).subscribe(emitted);

    expect(emitted).toHaveBeenCalledWith(null);
    expect(errors.showErrorSnackbar).toHaveBeenCalledWith(
      'Your application has been closed due to reaching the maximum number of declines.'
    );
    expect(store.processing()).toBeFalse();
  });

  it('decline_otherError_emitsNothing', () => {
    closeWith({ reason: 'Too far' });
    rooms.declineOffer.and.returnValue(failure(500));
    const emitted = jasmine.createSpy('emitted');

    store.decline(allocation).subscribe(emitted);

    expect(emitted).not.toHaveBeenCalled();
    expect(errors.showErrorSnackbar).toHaveBeenCalledWith(
      'Failed to decline offer. Please try again or contact support.'
    );
    expect(store.processing()).toBeFalse();
  });
});
