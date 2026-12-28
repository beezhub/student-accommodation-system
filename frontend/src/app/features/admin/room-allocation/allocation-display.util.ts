import { RoomAllocationResponse } from '../../../core/services/room-allocation.service';

/** The statuses the filter offers, in display order. */
export const ALLOCATION_STATUSES: readonly string[] = [
  'OFFERED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'CHECK_IN_EXPIRED',
  'ACTIVE',
  'COMPLETED',
  // Ending a lease early now writes TERMINATED rather than COMPLETED (GH-138).
  'TERMINATED',
  'CANCELLED',
];

export function getInitials(allocation: RoomAllocationResponse): string {
  const f = allocation.studentFirstName?.[0] ?? '';
  const l = allocation.studentLastName?.[0] ?? '';
  return (f + l).toUpperCase();
}

export function getStatusClass(status: string): string {
  return status.toLowerCase();
}

export function getStatusIcon(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'check_circle';
    case 'COMPLETED':
      return 'done_all';
    case 'TERMINATED':
      return 'gavel';
    case 'CANCELLED':
      return 'cancel';
    case 'EXPIRED':
      return 'timer_off';
    case 'CHECK_IN_EXPIRED':
      return 'event_busy';
    default:
      return 'help';
  }
}
