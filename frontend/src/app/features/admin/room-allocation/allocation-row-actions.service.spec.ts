import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { AllocationRowActionsService } from './allocation-row-actions.service';
import {
  RoomAllocationResponse,
  RoomAllocationService,
} from '../../../core/services/room-allocation.service';

const ALLOCATION = {
  id: 7,
  studentFirstName: 'Thandi',
  studentLastName: 'Mokoena',
  roomNumber: '101',
} as RoomAllocationResponse;

describe('AllocationRowActionsService', () => {
  function setup(...answers: boolean[]) {
    const dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValues(
      ...answers.map((answer) => ({ afterClosed: () => of(answer) } as never))
    );
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    const allocations = jasmine.createSpyObj<RoomAllocationService>('RoomAllocationService', [
      'endAllocation',
      'deleteAllocation',
      'checkIn',
      'checkOut',
    ]);
    TestBed.configureTestingModule({
      providers: [
        AllocationRowActionsService,
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: RoomAllocationService, useValue: allocations },
      ],
    });
    const onDone = jasmine.createSpy('onDone');
    return {
      actions: TestBed.inject(AllocationRowActionsService),
      dialog,
      snackBar,
      allocations,
      onDone,
    };
  }

  it('endAllocation_confirmed_endsItAndCallsOnDone', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    allocations.endAllocation.and.returnValue(of(ALLOCATION));

    actions.endAllocation(ALLOCATION, onDone);

    expect(allocations.endAllocation).toHaveBeenCalledWith(7);
    expect(snackBar.open).toHaveBeenCalledWith('Allocation ended successfully', 'Close', {
      duration: 3000,
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('endAllocation_notConfirmed_doesNotCallTheServer', () => {
    const { actions, allocations, onDone } = setup(false);

    actions.endAllocation(ALLOCATION, onDone);

    expect(allocations.endAllocation).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('endAllocation_serverFails_showsAMessage', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    spyOn(console, 'error');
    allocations.endAllocation.and.returnValue(throwError(() => new Error('down')));

    actions.endAllocation(ALLOCATION, onDone);

    expect(snackBar.open).toHaveBeenCalledWith('Failed to end allocation', 'Close', {
      duration: 5000,
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('deleteAllocation_confirmed_deletesItAndCallsOnDone', () => {
    const { actions, allocations, onDone } = setup(true);
    allocations.deleteAllocation.and.returnValue(of(undefined));

    actions.deleteAllocation(ALLOCATION, onDone);

    expect(allocations.deleteAllocation).toHaveBeenCalledWith(7);
    expect(onDone).toHaveBeenCalled();
  });

  it('deleteAllocation_serverFails_showsAMessage', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    spyOn(console, 'error');
    allocations.deleteAllocation.and.returnValue(throwError(() => new Error('down')));

    actions.deleteAllocation(ALLOCATION, onDone);

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete allocation', 'Close', {
      duration: 5000,
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('checkIn_confirmed_checksInWithoutOverride', () => {
    const { actions, allocations, onDone } = setup(true);
    allocations.checkIn.and.returnValue(of(ALLOCATION));

    actions.checkIn(ALLOCATION, onDone);

    expect(allocations.checkIn).toHaveBeenCalledOnceWith(7, false);
    expect(onDone).toHaveBeenCalled();
  });

  it('checkIn_deadlinePassedAndOverridden_checksInAgainWithOverride', () => {
    const { actions, allocations, dialog, onDone } = setup(true, true);
    const refusal = new HttpErrorResponse({
      status: 409,
      error: { errors: ['The check-in deadline passed on 1 Feb'] },
    });
    allocations.checkIn.and.returnValues(
      throwError(() => refusal),
      of(ALLOCATION)
    );

    actions.checkIn(ALLOCATION, onDone);

    expect(dialog.open).toHaveBeenCalledTimes(2);
    expect(allocations.checkIn.calls.allArgs()).toEqual([
      [7, false],
      [7, true],
    ]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('checkIn_deadlinePassedAndNotOverridden_stops', () => {
    const { actions, allocations, onDone } = setup(true, false);
    allocations.checkIn.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { errors: ['check-in deadline passed'] } })
      )
    );

    actions.checkIn(ALLOCATION, onDone);

    expect(allocations.checkIn).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('checkIn_otherFailure_showsTheServerMessage', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    spyOn(console, 'error');
    allocations.checkIn.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { errors: ['Not accepted'] } }))
    );

    actions.checkIn(ALLOCATION, onDone);

    expect(snackBar.open).toHaveBeenCalledWith('Not accepted', 'Close', { duration: 5000 });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('checkOut_confirmed_checksOutAndCallsOnDone', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    allocations.checkOut.and.returnValue(of(ALLOCATION));

    actions.checkOut(ALLOCATION, onDone);

    expect(allocations.checkOut).toHaveBeenCalledWith(7);
    expect(snackBar.open).toHaveBeenCalledWith('Check-out confirmed successfully', 'Close', {
      duration: 3000,
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('checkOut_serverFails_showsAMessage', () => {
    const { actions, allocations, snackBar, onDone } = setup(true);
    spyOn(console, 'error');
    allocations.checkOut.and.returnValue(throwError(() => new Error('down')));

    actions.checkOut(ALLOCATION, onDone);

    expect(snackBar.open).toHaveBeenCalledWith('Failed to confirm check-out', 'Close', {
      duration: 5000,
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});
