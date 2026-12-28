import { RoomResponse } from '../../../core/services/room.service';
import {
  ROOM_COLUMNS,
  getOccupancyClass,
  getOccupancyText,
  getYearRestrictionTooltip,
} from './room-display.util';

const room = (over: Partial<RoomResponse>): RoomResponse => ({ ...over } as RoomResponse);

describe('room display helpers', () => {
  it('ROOM_COLUMNS_startsWithSelectAndEndsWithActions', () => {
    expect(ROOM_COLUMNS[0]).toBe('select');
    expect(ROOM_COLUMNS[ROOM_COLUMNS.length - 1]).toBe('actions');
  });

  it('getOccupancyText_missingValues_returnsDashes', () => {
    expect(getOccupancyText(room({}))).toBe('- / -');
    expect(getOccupancyText(room({ currentOccupancy: 1, capacity: 2 }))).toBe('1 / 2');
  });

  it('getOccupancyClass_eachLevel_returnsItsClass', () => {
    expect(getOccupancyClass(room({ currentOccupancy: 0, capacity: 2 }))).toBe('empty');
    expect(getOccupancyClass(room({ currentOccupancy: 1, capacity: 2 }))).toBe('partial');
    expect(getOccupancyClass(room({ currentOccupancy: 2, capacity: 2 }))).toBe('full');
    expect(getOccupancyClass(room({ currentOccupancy: 0, capacity: 0 }))).toBe('empty');
  });

  it('getYearRestrictionTooltip_eachLimit_describesIt', () => {
    expect(getYearRestrictionTooltip(room({ minYearOfStudy: 2, maxYearOfStudy: 3 }))).toBe(
      'Year 2 - 3 students only'
    );
    expect(getYearRestrictionTooltip(room({ minYearOfStudy: 2 }))).toBe('Year 2+ students only');
    expect(getYearRestrictionTooltip(room({ maxYearOfStudy: 1 }))).toBe(
      'Up to Year 1 students only'
    );
    expect(getYearRestrictionTooltip(room({}))).toBe('Year of Study Restriction');
  });
});
