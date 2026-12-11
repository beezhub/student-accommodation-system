import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { BulkRoomFormDialogComponent } from './bulk-room-form-dialog.component';
import { RoomResponse, RoomService } from '../../../../core/services/room.service';
import { BuildingResponse } from '../../../../core/services/building.service';

const BUILDINGS = [{ id: 1, name: 'North Hall' }] as BuildingResponse[];

describe('BulkRoomFormDialogComponent', () => {
  function setup() {
    const rooms = jasmine.createSpyObj<RoomService>('RoomService', ['createBulkRooms']);
    const dialogRef = jasmine.createSpyObj<MatDialogRef<BulkRoomFormDialogComponent>>(
      'MatDialogRef',
      ['close']
    );
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      imports: [BulkRoomFormDialogComponent, NoopAnimationsModule],
      providers: [
        { provide: RoomService, useValue: rooms },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { buildings: BUILDINGS } },
      ],
    });
    // The component imports MatSnackBarModule itself, so the spy has to be an override.
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBar });
    const fixture = TestBed.createComponent(BulkRoomFormDialogComponent);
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

  it('opened_defaultValues_previewsFiveRooms', () => {
    const { component, page } = setup();

    expect(component.generatedRoomNumbers).toEqual(['1', '2', '3', '4', '5']);
    expect(page.querySelectorAll('.room-chip').length).toBe(5);
  });

  it('formChanges_prefixAndStart_updatesThePreview', () => {
    const { component } = setup();

    component.bulkForm.patchValue({ prefix: 'A-', startNumber: 101, count: 3 });

    expect(component.generatedRoomNumbers).toEqual(['A-101', 'A-102', 'A-103']);
  });

  it('formChanges_moreThanTwelve_showsTwelveChipsAndTheRest', () => {
    const { fixture, component, page } = setup();

    component.bulkForm.patchValue({ count: 15 });
    fixture.detectChanges();

    expect(page.querySelectorAll('.room-chip:not(.more)').length).toBe(12);
    expect(page.querySelector('.room-chip.more')?.textContent?.trim()).toBe('+3 more');
  });

  it('formChanges_countOverTheLimit_clearsThePreview', () => {
    const { component } = setup();

    component.bulkForm.patchValue({ count: 101 });

    expect(component.generatedRoomNumbers).toEqual([]);
  });

  it('onSubmit_succeeds_createsEveryPreviewedRoomAndCloses', () => {
    const { component, rooms, dialogRef, snackBar } = setup();
    rooms.createBulkRooms.and.returnValue(of([{}, {}] as RoomResponse[]));
    component.bulkForm.patchValue({ buildingId: 1, count: 2, capacity: 3 });

    component.onSubmit();

    expect(rooms.createBulkRooms).toHaveBeenCalledWith([
      { roomNumber: '1', capacity: 3, currentOccupancy: 0, status: 'AVAILABLE', buildingId: 1 },
      { roomNumber: '2', capacity: 3, currentOccupancy: 0, status: 'AVAILABLE', buildingId: 1 },
    ]);
    expect(snackBar.open).toHaveBeenCalledWith('Successfully created 2 rooms', 'Close', {
      duration: 3000,
    });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('onSubmit_serverRefuses_showsTheFallbackAndStaysOpen', () => {
    const { component, rooms, dialogRef, snackBar } = setup();
    spyOn(console, 'error');
    rooms.createBulkRooms.and.returnValue(throwError(() => ({ error: {} })));
    component.bulkForm.patchValue({ buildingId: 1 });

    component.onSubmit();

    expect(snackBar.open).toHaveBeenCalledWith(
      'Failed to create rooms. Check for duplicate room numbers.',
      'Close',
      { duration: 5000 }
    );
    expect(component.isSubmitting).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('onSubmit_noBuilding_sendsNothing', () => {
    const { component, rooms } = setup();

    component.onSubmit();

    expect(rooms.createBulkRooms).not.toHaveBeenCalled();
  });

  it('onCancel_called_closesWithoutAResult', () => {
    const { component, dialogRef } = setup();

    component.onCancel();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });
});
