import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatChipsModule } from '@angular/material/chips';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';
import { BuildingService, BuildingResponse } from '../../../../core/services/building.service';
import { InstitutionService } from '../../../../core/services/institution.service';
import { Institution } from '../../../../core/models/institution.model';
import { GeocodingService, AddressSuggestion } from '../../../../core/services/geocoding.service';
import { TenantService, Tenant } from '../../../../core/services/tenant.service';
import { RoleService } from '../../../../core/services/role.service';
import { displayAddress, editFormValue, toBuildingRequest } from './building-form.util';

@Component({
  selector: 'app-building-form-dialog',
  templateUrl: './building-form-dialog.component.html',
  styleUrls: ['./building-form-dialog.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatIconModule,
    MatSelectModule,
    MatChipsModule,
    MatAutocompleteModule,
  ],
})
export class BuildingFormDialogComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private buildingService = inject(BuildingService);
  private institutionService = inject(InstitutionService);
  private geocodingService = inject(GeocodingService);
  private tenantService = inject(TenantService);
  private roleService = inject(RoleService);
  private snackBar = inject(MatSnackBar);
  dialogRef = inject<MatDialogRef<BuildingFormDialogComponent>>(MatDialogRef);
  data = inject<{
    mode: 'create' | 'edit';
    building?: BuildingResponse;
  }>(MAT_DIALOG_DATA);

  buildingForm: FormGroup;
  isSubmitting = false;
  institutions: Institution[] = [];
  companies: Tenant[] = [];

  /**
   * A platform admin's own tenant is the platform sentinel, which cannot own buildings, so they
   * must name the company. A tenant admin has exactly one and the backend derives it (GH-213).
   */
  readonly showCompanySelector = this.data.mode === 'create' && this.roleService.isPlatformAdmin();
  addressSuggestions: AddressSuggestion[] = [];
  isSearching = false;

  /**
   * Off until maps-config says otherwise. Without this check the form searched on every pause in
   * typing, and with no key on the server each search was a 503 that could never succeed.
   */
  addressLookupEnabled = false;

  /** One per pick: Google bills the searches and the resolve that ends them as one session. */
  private sessionToken = this.geocodingService.newSessionToken();

  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  constructor() {
    this.buildingForm = this.fb.group({
      name: ['', Validators.required],
      address: [''],
      placeId: [''],
      latitude: [null],
      longitude: [null],
      totalFloors: [null],
      description: [''],
      institutionIds: [[]],
      tenantId: [null],
    });

    if (this.showCompanySelector) {
      this.buildingForm.get('tenantId')?.addValidators(Validators.required);
    }
  }

  ngOnInit(): void {
    this.loadInstitutions();
    this.setupAddressSearch();

    if (this.showCompanySelector) {
      this.loadCompanies();
    }

    if (this.data.mode === 'edit' && this.data.building) {
      this.buildingForm.patchValue(editFormValue(this.data.building));
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setupAddressSearch(): void {
    this.geocodingService
      .isEnabled()
      .pipe(takeUntil(this.destroy$))
      .subscribe((enabled) => (this.addressLookupEnabled = enabled));

    this.searchSubject
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap((query) => {
          if (!this.addressLookupEnabled || !query || query.length < 3) {
            this.addressSuggestions = [];
            this.isSearching = false;
            return [];
          }
          this.isSearching = true;
          return this.geocodingService.search(query, this.sessionToken);
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (suggestions) => {
          this.addressSuggestions = suggestions;
          this.isSearching = false;
        },
        error: () => {
          this.addressSuggestions = [];
          this.isSearching = false;
        },
      });
  }

  onAddressInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (this.buildingForm.get('placeId')?.value) {
      this.buildingForm.patchValue({ placeId: '', latitude: null, longitude: null });
    }
    this.searchSubject.next(value);
  }

  onSuggestionSelected(suggestion: AddressSuggestion): void {
    // The suggestion text is kept as the address: it is what the admin read and picked, house
    // number included. Coordinates are a second lookup, because suggestions do not carry them.
    this.buildingForm.patchValue({
      address: suggestion.displayName,
      placeId: suggestion.placeId,
      latitude: null,
      longitude: null,
    });
    this.addressSuggestions = [];

    const session = this.sessionToken;
    this.sessionToken = this.geocodingService.newSessionToken();
    this.geocodingService
      .resolve(suggestion.placeId, session)
      .pipe(takeUntil(this.destroy$))
      .subscribe((place) => {
        // The admin may have typed again, or picked another suggestion, while this was in flight.
        if (this.buildingForm.get('placeId')?.value !== suggestion.placeId) return;
        if (!place) {
          this.snackBar.open('Could not get the map location for that address', 'Close', {
            duration: 5000,
          });
          return;
        }
        this.buildingForm.patchValue({ latitude: place.latitude, longitude: place.longitude });
      });
  }

  readonly displayAddress = displayAddress;

  loadCompanies(): void {
    // Active companies only. A deactivated one stayed in this dropdown, so a new building could
    // still be created under a company that had been switched off (GH-267). Only reached when
    // showCompanySelector is true, which is create mode for a platform admin, so there is no
    // already-assigned value to preserve here: the backend refuses to move a building between
    // companies on edit, and the selector is not rendered then.
    this.tenantService
      .getActiveTenants()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (companies) => {
          this.companies = companies.filter((company) => company.id !== 0);
        },
        error: () => {
          this.snackBar.open('Could not load property companies', 'Close', { duration: 5000 });
        },
      });
  }

  loadInstitutions(): void {
    this.institutionService.getInstitutions().subscribe({
      next: (institutions) => {
        this.institutions = institutions;
      },
      error: (error) => {
        console.error('Error loading institutions:', error);
      },
    });
  }

  onSubmit(): void {
    if (!this.buildingForm.valid) {
      return;
    }

    this.isSubmitting = true;

    const formValue = this.buildingForm.value;
    const buildingData = toBuildingRequest(formValue);

    // Only on create, and only from a platform admin. Sending it on an edit is refused by the
    // backend, because moving a building between companies would re-home everything under it.
    if (this.showCompanySelector) {
      buildingData.tenantId = formValue.tenantId;
    }

    const operation =
      this.data.mode === 'create'
        ? this.buildingService.createBuilding(buildingData)
        : this.buildingService.updateBuilding(this.data.building!.id, buildingData);

    operation.subscribe({
      next: () => {
        this.snackBar.open(
          `Building ${this.data.mode === 'create' ? 'created' : 'updated'} successfully`,
          'Close',
          { duration: 3000 }
        );
        this.dialogRef.close(true);
      },
      error: (error) => {
        console.error('Error saving building:', error);
        this.snackBar.open(error.error?.message || 'Failed to save building', 'Close', {
          duration: 5000,
        });
        this.isSubmitting = false;
      },
    });
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }
}
