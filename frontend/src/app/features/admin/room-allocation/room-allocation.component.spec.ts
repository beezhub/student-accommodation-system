import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { PageEvent } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { RoomAllocationComponent } from './room-allocation.component';
import {
  RoomAllocationResponse,
  RoomAllocationService,
} from '../../../core/services/room-allocation.service';
import { BuildingService } from '../../../core/services/building.service';

describe('RoomAllocationComponent', () => {
  const allocation = {
    id: 7,
    studentFirstName: 'Thandi',
    studentLastName: 'Mokoena',
  } as RoomAllocationResponse;

  function setUp(confirmed = true) {
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    const dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValue({ afterClosed: () => of(confirmed) } as never);
    const allocations = jasmine.createSpyObj<RoomAllocationService>('RoomAllocationService', [
      'searchAllocations',
      'endAllocation',
    ]);
    allocations.searchAllocations.and.returnValue(
      of({ content: [allocation], totalElements: 1 }) as never
    );
    const buildings = jasmine.createSpyObj<BuildingService>('BuildingService', [
      'getAllBuildingsNoPagination',
    ]);
    buildings.getAllBuildingsNoPagination.and.returnValue(of([]));
    TestBed.configureTestingModule({
      imports: [RoomAllocationComponent],
      providers: [
        provideNoopAnimations(),
        { provide: RoomAllocationService, useValue: allocations },
        { provide: BuildingService, useValue: buildings },
      ],
    });
    // The component imports these modules itself, so the spies have to be overrides.
    TestBed.overrideProvider(MatDialog, { useValue: dialog });
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBar });
    const component = TestBed.createComponent(RoomAllocationComponent).componentInstance;
    return { component, snackBar, allocations, dialog };
  }

  it('ngOnInit_serverAnswers_loadsAllocationsAndTotal', () => {
    const { component } = setUp();

    component.ngOnInit();

    expect(component.allocations).toEqual([allocation]);
    expect(component.totalElements).toBe(1);
    expect(component.isLoading).toBeFalse();
  });

  it('loadAllocations_serverFails_showsAMessageAndStopsLoading', () => {
    const { component, allocations, snackBar } = setUp();
    spyOn(console, 'error');
    allocations.searchAllocations.and.returnValue(throwError(() => new Error('down')));

    component.loadAllocations();

    expect(snackBar.open).toHaveBeenCalledWith('Failed to load allocations', 'Close', {
      duration: 3000,
    });
    expect(component.isLoading).toBeFalse();
  });

  it('endAllocation_confirmed_endsItAndReloads', () => {
    const { component, allocations } = setUp();
    allocations.endAllocation.and.returnValue(of(allocation));

    component.endAllocation(allocation);

    expect(allocations.endAllocation).toHaveBeenCalledWith(7);
    expect(allocations.searchAllocations).toHaveBeenCalledTimes(1);
  });

  it('endAllocation_notConfirmed_doesNotCallTheServer', () => {
    const { component, allocations } = setUp(false);

    component.endAllocation(allocation);

    expect(allocations.endAllocation).not.toHaveBeenCalled();
  });

  it('onClearFilters_filterSet_clearsItAndGoesBackToTheFirstPage', () => {
    const { component } = setUp();
    component.filterForm.patchValue({ studentName: 'Thandi', status: 'ACTIVE' });
    component.currentPage = 3;
    expect(component.activeFilterCount).toBe(2);

    component.onClearFilters();

    expect(component.activeFilterCount).toBe(0);
    expect(component.currentPage).toBe(0);
  });

  it('onPageChange_newPage_loadsThatPage', () => {
    const { component, allocations } = setUp();

    component.onPageChange({ pageIndex: 2, pageSize: 50 } as PageEvent);

    expect(allocations.searchAllocations).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 2, size: 50 })
    );
  });

  it('statuses_exposed_matchTheFilterList', () => {
    const { component } = setUp();

    expect(component.statuses).toContain('CHECK_IN_EXPIRED');
    expect(component.getInitials(allocation)).toBe('TM');
  });
});
