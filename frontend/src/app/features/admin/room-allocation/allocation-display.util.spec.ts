import { RoomAllocationResponse } from '../../../core/services/room-allocation.service';
import {
  ALLOCATION_STATUSES,
  getInitials,
  getStatusClass,
  getStatusIcon,
} from './allocation-display.util';

describe('allocation display helpers', () => {
  it('ALLOCATION_STATUSES_includesTerminated', () => {
    expect(ALLOCATION_STATUSES).toContain('TERMINATED');
    expect(ALLOCATION_STATUSES.length).toBe(9);
  });

  it('getInitials_names_returnsUpperCaseInitials', () => {
    const allocation = {
      studentFirstName: 'thandi',
      studentLastName: 'mokoena',
    } as RoomAllocationResponse;

    expect(getInitials(allocation)).toBe('TM');
    expect(getInitials({} as RoomAllocationResponse)).toBe('');
  });

  it('getStatusClass_status_returnsItInLowerCase', () => {
    expect(getStatusClass('CHECK_IN_EXPIRED')).toBe('check_in_expired');
  });

  it('getStatusIcon_eachStatus_returnsItsIcon', () => {
    expect(getStatusIcon('ACTIVE')).toBe('check_circle');
    expect(getStatusIcon('COMPLETED')).toBe('done_all');
    expect(getStatusIcon('TERMINATED')).toBe('gavel');
    expect(getStatusIcon('CANCELLED')).toBe('cancel');
    expect(getStatusIcon('EXPIRED')).toBe('timer_off');
    expect(getStatusIcon('CHECK_IN_EXPIRED')).toBe('event_busy');
    expect(getStatusIcon('OFFERED')).toBe('help');
  });
});
