import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  RoomAllocationService,
  RoomAllocationResponse,
  PageResponse,
} from '../../../core/services/room-allocation.service';
import { BuildingService, BuildingResponse } from '../../../core/services/building.service';

// Material imports
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatChipsModule } from '@angular/material/chips';
import { ModernStatusBadgeComponent } from '../../../shared/modern-status-badge/modern-status-badge.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';

import { InstitutionIntakeFilterComponent } from '../../../shared/components/institution-intake-filter/institution-intake-filter.component';
import { AllocationRowActionsService } from './allocation-row-actions.service';
import {
  ALLOCATION_STATUSES,
  getInitials,
  getStatusClass,
  getStatusIcon,
} from './allocation-display.util';

@Component({
  selector: 'app-room-allocation',
  templateUrl: './room-allocation.component.html',
  styleUrls: ['./room-allocation.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    InstitutionIntakeFilterComponent,
    ReactiveFormsModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatMenuModule,
    MatDividerModule,
    MatChipsModule,
    ModernStatusBadgeComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
  ],
  providers: [AllocationRowActionsService],
})
export class RoomAllocationComponent implements OnInit {
  private allocationService = inject(RoomAllocationService);
  private buildingService = inject(BuildingService);
  private fb = inject(FormBuilder);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private rowActions = inject(AllocationRowActionsService);

  allocations: RoomAllocationResponse[] = [];
  buildings: BuildingResponse[] = [];
  displayedColumns: string[] = [
    'studentName',
    'roomNumber',
    'buildingName',
    'allocationDate',
    'status',
    'actions',
  ];

  isLoading = false;
  totalElements = 0;
  pageSize = 20;
  currentPage = 0;

  // Filter panel state
  filtersVisible = false;

  filterForm: FormGroup;

  statuses = [...ALLOCATION_STATUSES];

  constructor() {
    this.filterForm = this.fb.group({
      studentName: [''],
      roomNumber: [''],
      buildingId: [''],
      status: [''],
      institutionId: [''],
      intakeId: [''],
    });
  }

  ngOnInit(): void {
    this.loadBuildings();
    this.loadAllocations();
  }

  loadBuildings(): void {
    this.buildingService.getAllBuildingsNoPagination().subscribe({
      next: (buildings) => {
        this.buildings = buildings;
      },
      error: (error) => {
        console.error('Failed to load buildings:', error);
      },
    });
  }

  loadAllocations(): void {
    this.isLoading = true;
    const filters = {
      ...this.filterForm.value,
      page: this.currentPage,
      size: this.pageSize,
    };

    this.allocationService.searchAllocations(filters).subscribe({
      next: (response: PageResponse<RoomAllocationResponse>) => {
        this.allocations = response.content;
        this.totalElements = response.totalElements;
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Failed to load allocations:', error);
        this.snackBar.open('Failed to load allocations', 'Close', { duration: 3000 });
        this.isLoading = false;
      },
    });
  }

  onFilter(): void {
    this.currentPage = 0;
    this.loadAllocations();
  }

  onClearFilters(): void {
    this.filterForm.reset();
    this.currentPage = 0;
    this.loadAllocations();
  }

  onPageChange(event: PageEvent): void {
    this.currentPage = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadAllocations();
  }

  openAllocateDialog(): void {
    import('./allocate-dialog/allocate-dialog.component').then((m) => {
      const dialogRef = this.dialog.open(m.AllocateDialogComponent, {
        width: '700px',
        data: {},
      });

      dialogRef.afterClosed().subscribe((result) => {
        if (result) {
          this.loadAllocations();
        }
      });
    });
  }

  moveStudent(allocation: RoomAllocationResponse): void {
    import('../allocation-move-dialog/allocation-move-dialog.component').then((m) => {
      const dialogRef = this.dialog.open(m.AllocationMoveDialogComponent, {
        width: '600px',
        data: {
          allocationId: allocation.id,
          studentId: allocation.studentId,
          studentName: `${allocation.studentFirstName} ${allocation.studentLastName}`,
          currentRoom: {
            buildingName: allocation.buildingName,
            roomNumber: allocation.roomNumber,
          },
        },
      });

      dialogRef.afterClosed().subscribe((result) => {
        if (result) {
          this.loadAllocations();
        }
      });
    });
  }

  /**
   * GH-198: enforcing the offer deadline on the accept path left a lapsed offer with no recovery
   * route. An admin can move the deadline, which hands the decision back to the student rather
   * than accepting on their behalf.
   */
  extendOffer(allocation: RoomAllocationResponse): void {
    import('../extend-offer-dialog/extend-offer-dialog.component').then((m) => {
      const dialogRef = this.dialog.open(m.ExtendOfferDialogComponent, {
        width: '480px',
        data: {
          allocationId: allocation.id,
          studentName: `${allocation.studentFirstName} ${allocation.studentLastName}`,
          roomNumber: allocation.roomNumber,
          buildingName: allocation.buildingName,
          currentDeadline: allocation.offerExpiryDate,
        },
      });

      dialogRef.afterClosed().subscribe((result) => {
        if (result) {
          this.loadAllocations();
        }
      });
    });
  }

  endAllocation(allocation: RoomAllocationResponse): void {
    this.rowActions.endAllocation(allocation, () => this.loadAllocations());
  }

  deleteAllocation(allocation: RoomAllocationResponse): void {
    this.rowActions.deleteAllocation(allocation, () => this.loadAllocations());
  }

  checkIn(allocation: RoomAllocationResponse): void {
    this.rowActions.checkIn(allocation, () => this.loadAllocations());
  }

  checkOut(allocation: RoomAllocationResponse): void {
    this.rowActions.checkOut(allocation, () => this.loadAllocations());
  }

  // ── UI helpers ──────────────────────────────────────────────

  get activeFilterCount(): number {
    const v = this.filterForm.value;
    return [
      v.studentName,
      v.roomNumber,
      v.buildingId,
      v.status,
      v.institutionId,
      v.intakeId,
    ].filter((x) => x !== null && x !== '' && x !== undefined).length;
  }

  toggleFilters(): void {
    this.filtersVisible = !this.filtersVisible;
  }

  readonly getInitials = getInitials;
  readonly getStatusClass = getStatusClass;
  readonly getStatusIcon = getStatusIcon;
}
