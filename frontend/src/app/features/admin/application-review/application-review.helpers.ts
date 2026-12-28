import { BuildingResponse } from '../../../core/services/building.service';

/** Columns of the application table, in display order. */
export const REVIEW_COLUMNS: readonly string[] = [
  'studentName',
  'applicationCode',
  'preferredBuilding',
  'allocationScore',
  'documentStatus',
  'allocationStatus',
  'status',
  'applicationDate',
  'actions',
];

export interface StatusOption {
  value: string;
  label: string;
}

/** Every application status the status filter offers. */
export const APPLICATION_STATUS_OPTIONS: readonly StatusOption[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'CHANGES_REQUESTED', label: 'Changes Requested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'AWAITING_ALLOCATION', label: 'Awaiting Allocation' },
  { value: 'ALLOCATED', label: 'Allocated' },
  { value: 'CHECKED_IN', label: 'Checked In' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export const ALLOCATION_STATUS_OPTIONS: readonly StatusOption[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'ALLOCATED', label: 'Allocated' },
  { value: 'REJECTED', label: 'Rejected' },
];

/** The filter form's controls and starting values. The list opens on pending applications. */
export function filterFormConfig(): Record<string, string[]> {
  return {
    applicationCode: [''],
    studentName: [''],
    status: ['PENDING'],
    allocationStatus: [''],
    preferredBuilding: [''],
    startDate: [''],
    endDate: [''],
    institutionId: [''],
    intakeId: [''],
  };
}

/** The filter form's value, as the reactive form holds it. */
export interface ReviewFilterValue {
  applicationCode?: string;
  studentName?: string;
  status?: string;
  allocationStatus?: string;
  preferredBuilding?: string | BuildingResponse;
  startDate?: Date | string;
  endDate?: Date | string;
  institutionId?: number | '';
  intakeId?: number | '';
}

const FILTER_KEYS: (keyof ReviewFilterValue)[] = [
  'applicationCode',
  'studentName',
  'status',
  'allocationStatus',
  'preferredBuilding',
  'startDate',
  'endDate',
  'institutionId',
  'intakeId',
];

/** How many filters have a value, for the badge on the filter toggle. */
export function countActiveFilters(value: ReviewFilterValue): number {
  return FILTER_KEYS.filter((key) => !!value[key]).length;
}

/** A date for the search API: a picked Date as yyyy-MM-dd in local time, a typed string as is. */
export function toSearchDate(date: Date | string): string {
  if (!date) return '';
  if (typeof date === 'string') return date;
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/** The search request for a filter form value and page. Empty filters are left out. */
export function toSearchFilters(formValue: ReviewFilterValue, page: number, size: number) {
  return {
    applicationCode: formValue.applicationCode,
    studentName: formValue.studentName,
    status: formValue.status,
    allocationStatus: formValue.allocationStatus || undefined,
    preferredBuilding:
      formValue.preferredBuilding && typeof formValue.preferredBuilding === 'object'
        ? formValue.preferredBuilding.name
        : formValue.preferredBuilding || undefined,
    startDate: formValue.startDate ? toSearchDate(formValue.startDate) : undefined,
    endDate: formValue.endDate ? toSearchDate(formValue.endDate) : undefined,
    institutionId: formValue.institutionId || undefined,
    intakeId: formValue.intakeId || undefined,
    page,
    size,
  };
}

/** Buildings whose name contains the typed text, ignoring case. */
export function matchBuildings(buildings: BuildingResponse[], value: string): BuildingResponse[] {
  const filterValue = value.toLowerCase();
  return buildings.filter((building) => building.name.toLowerCase().includes(filterValue));
}

/** The building autocomplete shows a picked building by name and typed text as typed. */
export function displayBuilding(building: BuildingResponse | string): string {
  if (typeof building === 'string') return building;
  return building ? building.name : '';
}

export function scoreRingStyle(score: number | null | undefined): Record<string, string> {
  if (score === null || score === undefined) return {};
  const pct = Math.min(100, Math.max(0, score));
  const color = score >= 80 ? '#059669' : score >= 50 ? '#d97706' : '#dc2626';
  return { '--score-pct': `${pct}`, '--ring-color': color };
}

export function scoreClass(score: number | undefined): string {
  if (score === undefined || score === null) return '';
  if (score >= 80) return 'score-high';
  if (score >= 50) return 'score-medium';
  return 'score-low';
}

export function statusIcon(status: string): string {
  switch (status) {
    case 'PENDING':
      return 'pending_actions';
    case 'APPROVED':
      return 'check_circle';
    case 'REJECTED':
      return 'cancel';
    default:
      return 'help';
  }
}
