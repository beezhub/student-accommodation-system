import { BuildingResponse } from '../../../core/services/building.service';
import {
  getAvailabilityClass,
  getAvailabilityText,
  getCapacityTypes,
  getPriceDisplay,
} from './building-display.util';

const building = (over: Partial<BuildingResponse>): BuildingResponse =>
  ({ ...over } as BuildingResponse);

describe('building display helpers', () => {
  it('getPriceDisplay_noRate_returnsPriceOnRequest', () => {
    expect(getPriceDisplay(building({}))).toBe('Price on request');
  });

  it('getPriceDisplay_sameMinAndMax_returnsFromPrice', () => {
    const text = getPriceDisplay(building({ minMonthlyRate: 3000, maxMonthlyRate: 3000 }));
    expect(text).toMatch(/^From R.*\/month$/);
  });

  it('getPriceDisplay_range_returnsRange', () => {
    const text = getPriceDisplay(building({ minMonthlyRate: 3000, maxMonthlyRate: 5000 }));
    expect(text).toContain(' – ');
  });

  it('getAvailabilityText_handlesZeroOneMany', () => {
    expect(getAvailabilityText(building({ availableRoomCount: 0 }))).toBe('No rooms available');
    expect(getAvailabilityText(building({ availableRoomCount: 1 }))).toBe('1 room available');
    expect(getAvailabilityText(building({ availableRoomCount: 3 }))).toBe('3 rooms available');
  });

  it('getAvailabilityClass_mapsCountToClass', () => {
    expect(getAvailabilityClass(building({ availableRoomCount: 0 }))).toBe('availability-none');
    expect(getAvailabilityClass(building({ availableRoomCount: 2 }))).toBe('availability-limited');
    expect(getAvailabilityClass(building({ availableRoomCount: 5 }))).toBe('availability-good');
  });

  it('getCapacityTypes_mixedRooms_returnsSortedUniqueLabels', () => {
    const rooms = [{ capacity: 2 }, { capacity: 1 }, { capacity: 2 }, { capacity: 4 }];
    const result = getCapacityTypes(building({ rooms } as unknown as Partial<BuildingResponse>));
    expect(result).toEqual(['Single', 'Double', 'Shared (4-person)']);
  });
});
