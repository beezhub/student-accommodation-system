import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { RoomFormDialogComponent } from './room-form-dialog.component';
import { RoomResponse, RoomService } from '../../../../core/services/room.service';
import { BuildingResponse } from '../../../../core/services/building.service';

const BUILDINGS = [{ id: 1, name: 'North Hall' }] as BuildingResponse[];
const ROOM = {
  id: 5,
  roomNumber: '101',
  buildingId: 1,
  capacity: 2,
  currentOccupancy: 1,
  monthlyRate: 2500,
  status: 'OCCUPIED',
} as RoomResponse;

describe('RoomFormDialogComponent', () => {
  function setup(data: { mode: 'create' | 'edit'; room?: RoomResponse }) {
    const rooms = jasmine.createSpyObj<RoomService>('RoomService', ['createRoom', 'updateRoom']);
    const dialogRef = jasmine.createSpyObj<MatDialogRef<RoomFormDialogComponent>>('MatDialogRef', [
      'close',
    ]);
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      imports: [RoomFormDialogComponent, NoopAnimationsModule],
      providers: [
        { provide: RoomService, useValue: rooms },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { ...data, buildings: BUILDINGS } },
      ],
    });
    // The component imports MatSnackBarModule itself, so the spy has to be an override.
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBar });
    const fixture = TestBed.createComponent(RoomFormDialogComponent);
    fixture.detectChanges();
    return {
      fixture,
      component: fixture.componentInstance,
      page: fixture.nativeElement as HTMLElement,
      rooms,
      dialogRef,
      snackBar,
    };
  }

  it('createMode_opened_showsTheCreateTitleAndDefaults', () => {
    const { component, page } = setup({ mode: 'create' });

    expect(page.querySelector('h2')?.textContent?.trim()).toBe('Add New Room');
    expect(component.roomForm.value).toEqual(
      jasmine.objectContaining({ capacity: 1, currentOccupancy: 0, status: 'AVAILABLE' })
    );
    expect(component.roomForm.valid).toBeFalse();
  });

  it('editMode_opened_fillsTheFormFromTheRoom', () => {
    const { component, page } = setup({ mode: 'edit', room: ROOM });

    expect(page.querySelector('h2')?.textContent?.trim()).toBe('Edit Room');
    expect(component.roomForm.value).toEqual({
      roomNumber: '101',
      buildingId: 1,
      capacity: 2,
      currentOccupancy: 1,
      monthlyRate: 2500,
      status: 'OCCUPIED',
    });
  });

  it('onSubmit_createSucceeds_createsTheRoomAndCloses', () => {
    const { component, rooms, dialogRef, snackBar } = setup({ mode: 'create' });
    rooms.createRoom.and.returnValue(of(ROOM));
    component.roomForm.patchValue({ roomNumber: '102', buildingId: 1 });

    component.onSubmit();

    expect(rooms.createRoom).toHaveBeenCalledWith(
      jasmine.objectContaining({ roomNumber: '102', buildingId: 1, capacity: 1 })
    );
    expect(snackBar.open).toHaveBeenCalledWith('Room created successfully', 'Close', {
      duration: 3000,
    });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('onSubmit_editSucceeds_updatesThatRoom', () => {
    const { component, rooms, dialogRef } = setup({ mode: 'edit', room: ROOM });
    rooms.updateRoom.and.returnValue(of(ROOM));

    component.onSubmit();

    expect(rooms.updateRoom).toHaveBeenCalledWith(
      5,
      jasmine.objectContaining({ roomNumber: '101' })
    );
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('onSubmit_serverRefuses_showsTheServerMessageAndStaysOpen', () => {
    const { component, rooms, dialogRef, snackBar } = setup({ mode: 'edit', room: ROOM });
    spyOn(console, 'error');
    rooms.updateRoom.and.returnValue(
      throwError(() => ({ error: { message: 'Room number already exists' } }))
    );

    component.onSubmit();

    expect(snackBar.open).toHaveBeenCalledWith('Room number already exists', 'Close', {
      duration: 5000,
    });
    expect(component.isSubmitting).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('onSubmit_invalidForm_sendsNothing', () => {
    const { component, rooms } = setup({ mode: 'create' });

    component.onSubmit();

    expect(rooms.createRoom).not.toHaveBeenCalled();
  });

  it('onCancel_called_closesWithoutAResult', () => {
    const { component, dialogRef } = setup({ mode: 'create' });

    component.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });
});
