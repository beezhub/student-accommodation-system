import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  AdminService,
  ApplicationResponse,
  initialsOf,
  PageResponse,
} from '../../../core/services/admin.service';
import { BuildingService, BuildingResponse } from '../../../core/services/building.service';

import { Observable, startWith, map, debounceTime, distinctUntilChanged } from 'rxjs';

// Material imports
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';

// Modern UI Components
import { ModernStatusBadgeComponent } from '../../../shared/modern-status-badge/modern-status-badge.component';
import { ErrorHandlingService, ParsedError } from '../../../core/services/error-handling.service';
import { ErrorDisplayComponent } from '../../../shared/error-display/error-display.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { InstitutionIntakeFilterComponent } from '../../../shared/components/institution-intake-filter/institution-intake-filter.component';
import { ApplicationFlagsComponent } from './application-flags/application-flags.component';
import { ApplicationRowActions } from './application-row-actions.service';
import {
  ALLOCATION_STATUS_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  REVIEW_COLUMNS,
  countActiveFilters,
  displayBuilding,
  filterFormConfig,
  matchBuildings,
  scoreClass,
  scoreRingStyle,
  statusIcon,
  toSearchFilters,
} from './application-review.helpers';

@Component({
  selector: 'app-application-review',
  templateUrl: './application-review.component.html',
  styleUrls: ['./application-review.component.scss'],
  standalone: true,
  imports: [
    ApplicationFlagsComponent,
    CommonModule,
    InstitutionIntakeFilterComponent,
    ReactiveFormsModule,
    MatCardModule,
    MatProgressBarModule,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    MatChipsModule,
    MatCheckboxModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatDialogModule,
    MatDividerModule,
    MatDatepickerModule,
    MatNativeDateModule,
    ModernStatusBadgeComponent,
    ErrorDisplayComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
  ],
  providers: [ApplicationRowActions],
})
export class ApplicationReviewComponent implements OnInit {
  private destroyRef = inject(DestroyRef);
  private adminService = inject(AdminService);
  private buildingService = inject(BuildingService);
  private fb = inject(FormBuilder);
  private errorService = inject(ErrorHandlingService);
  private rowActions = inject(ApplicationRowActions);

  applications: ApplicationResponse[] = [];
  displayedColumns: string[] = [...REVIEW_COLUMNS];

  isLoading = false;
  totalElements = 0;
  pageSize = 20;
  currentPage = 0;

  // Filter panel state
  filtersVisible = false;
  activeFilterCount = 0;

  // Summary tile counts, unfiltered
  counts = { total: 0, pending: 0, awaitingAllocation: 0, allocated: 0 };

  filterForm: FormGroup = this.fb.group(filterFormConfig());

  statuses = [...APPLICATION_STATUS_OPTIONS];

  // The filter the list on screen was actually loaded with, not one still being picked in the panel
  appliedStatus = '';

  allocationStatuses = [...ALLOCATION_STATUS_OPTIONS];

  buildings: BuildingResponse[] = [];
  filteredBuildings$!: Observable<BuildingResponse[]>;

  loadError: ParsedError | null = null;
  isRetrying = false;

  readonly displayBuilding = displayBuilding;
  readonly getScoreRingStyle = scoreRingStyle;
  readonly getScoreClass = scoreClass;
  readonly getStatusIcon = statusIcon;

  /** Row actions call this once the list on screen is out of date. */
  private readonly reload = () => this.loadApplications();

  ngOnInit(): void {
    this.loadBuildings();
    this.setupBuildingAutocomplete();
    this.loadApplications();
    this.loadCounts();
    this.computeActiveFilterCount();
    // valueChanges never completes, so without this the subscription outlives the component
    // and keeps it, its form and its closures alive for the life of the app (GH-157).
    this.filterForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.computeActiveFilterCount());
  }

  toggleFilters(): void {
    this.filtersVisible = !this.filtersVisible;
  }

  computeActiveFilterCount(): void {
    this.activeFilterCount = countActiveFilters(this.filterForm.value);
  }

  /** The summary tiles count every application, whatever filter the list below has on. */
  loadCounts(): void {
    this.adminService.getApplicationStatusCounts().subscribe({
      next: ({ total, byStatus }) =>
        (this.counts = {
          total,
          pending: byStatus.PENDING,
          awaitingAllocation: byStatus.AWAITING_ALLOCATION,
          allocated: byStatus.ALLOCATED,
        }),
      error: () => {},
    });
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

  setupBuildingAutocomplete(): void {
    this.filteredBuildings$ = this.filterForm.get('preferredBuilding')!.valueChanges.pipe(
      startWith(''),
      debounceTime(200),
      distinctUntilChanged(),
      map((value) => this.filterBuildings(value || ''))
    );
  }

  filterBuildings(value: string): BuildingResponse[] {
    return matchBuildings(this.buildings, value);
  }

  onBuildingSelected(event: MatAutocompleteSelectedEvent): void {
    const building = event.option.value;
    if (typeof building === 'object') {
      this.filterForm.get('preferredBuilding')!.setValue(building.name);
    }
  }

  loadApplications(): void {
    this.isLoading = true;
    this.loadError = null;
    this.isRetrying = true;

    const formValue = this.filterForm.value;
    this.appliedStatus = formValue.status;
    const filters = toSearchFilters(formValue, this.currentPage, this.pageSize);

    this.adminService.searchApplications(filters).subscribe({
      next: (response: PageResponse<ApplicationResponse>) => {
        this.applications = response.content;
        this.totalElements = response.totalElements;
        this.isLoading = false;
        this.isRetrying = false;
      },
      error: (error) => {
        console.error('Failed to load applications:', error);
        this.isLoading = false;
        this.isRetrying = false;
        this.loadError = this.errorService.parseError(error);
      },
    });
  }

  retryLoadApplications(): void {
    this.loadApplications();
  }
  dismissLoadError(): void {
    this.loadError = null;
  }

  onFilter(): void {
    this.currentPage = 0;
    this.loadApplications();
  }

  onClearFilters(): void {
    this.filterForm.reset({ status: '' });
    this.activeFilterCount = 0;
    this.currentPage = 0;
    this.loadApplications();
  }

  onPageChange(event: PageEvent): void {
    this.currentPage = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadApplications();
  }

  updateStatus(application: ApplicationResponse, status: string): void {
    this.rowActions.updateStatus(application, status, this.reload);
  }

  getStatusClass(status: string): string {
    return status.toLowerCase();
  }

  getStudentInitials(app: ApplicationResponse): string {
    return initialsOf(app.studentName) || '?';
  }

  openDetailDialog(application: ApplicationResponse): void {
    this.rowActions.openDetail(application, this.reload);
  }

  openAllocationDialog(application: ApplicationResponse): void {
    this.rowActions.openAllocation(application, this.reload);
  }

  openPreferencesDialog(application: ApplicationResponse): void {
    this.rowActions.openPreferences(application);
  }

  runAutoAllocation(application: ApplicationResponse): void {
    this.rowActions.autoAllocate(application, this.reload);
  }
}
