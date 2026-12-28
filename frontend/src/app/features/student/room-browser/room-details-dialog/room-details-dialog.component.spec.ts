import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { RoomResponse } from '../../../../core/services/room.service';
import { RoomDetailsDialogComponent } from './room-details-dialog.component';

describe('RoomDetailsDialogComponent', () => {
  let close: jasmine.Spy;

  function create(room: Partial<RoomResponse>) {
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      imports: [RoomDetailsDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            room: {
              id: 1,
              roomNumber: '12A',
              buildingName: 'Liesbeek House',
              capacity: 2,
              currentOccupancy: 1,
              status: 'AVAILABLE',
              ...room,
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(RoomDetailsDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('render_room_showsItsNumberAndBuilding', () => {
    const text = (create({}).nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Room 12A');
    expect(text).toContain('Liesbeek House');
  });

  it('getAvailableSpots_halfFull_isTheSpotsLeft', () => {
    const dialog = create({}).componentInstance;

    expect(dialog.getAvailableSpots()).toBe(1);
    expect(dialog.getOccupancyPercentage()).toBe(50);
    expect(dialog.getOccupancyClass()).toBe('medium');
  });

  it('getOccupancyClass_byOccupancy_namesTheBand', () => {
    expect(create({ currentOccupancy: 0 }).componentInstance.getOccupancyClass()).toBe('empty');
    TestBed.resetTestingModule();
    expect(create({ capacity: 4, currentOccupancy: 1 }).componentInstance.getOccupancyClass()).toBe(
      'low'
    );
    TestBed.resetTestingModule();
    expect(create({ currentOccupancy: 2 }).componentInstance.getOccupancyClass()).toBe('full');
  });

  it('getStatusColorAndIcon_eachStatus_matches', () => {
    const cases: [string, string, string][] = [
      ['AVAILABLE', 'primary', 'check_circle'],
      ['OCCUPIED', 'accent', 'schedule'],
      ['FULL', 'warn', 'block'],
      ['MAINTENANCE', '', 'build'],
      ['UNKNOWN', '', 'help'],
    ];
    for (const [status, color, icon] of cases) {
      TestBed.resetTestingModule();
      const dialog = create({ status }).componentInstance;

      expect(dialog.getStatusColor()).toBe(color);
      expect(dialog.getStatusIcon()).toBe(icon);
    }
  });

  it('onClose_closesTheDialog', () => {
    create({}).componentInstance.onClose();

    expect(close).toHaveBeenCalled();
  });
});
