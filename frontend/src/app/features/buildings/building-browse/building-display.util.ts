import { BuildingResponse } from '../../../core/services/building.service';

const CAPACITY_LABELS: Record<number, string> = { 1: 'Single', 2: 'Double', 3: 'Triple' };

function formatNumber(value: number): string {
  return value.toLocaleString('en-ZA', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function capacityLabel(capacity: number): string {
  return CAPACITY_LABELS[capacity] ?? `Shared (${capacity}-person)`;
}

export function getPriceDisplay(building: BuildingResponse): string {
  if (building.minMonthlyRate == null) return 'Price on request';
  const min = building.minMonthlyRate;
  const max = building.maxMonthlyRate;
  if (max == null || min === max) {
    return `From R${formatNumber(min)}/month`;
  }
  return `R${formatNumber(min)} – R${formatNumber(max)}/month`;
}

export function getAvailabilityText(building: BuildingResponse): string {
  const count = building.availableRoomCount ?? 0;
  if (count === 0) return 'No rooms available';
  return `${count} room${count !== 1 ? 's' : ''} available`;
}

export function getAvailabilityClass(building: BuildingResponse): string {
  const count = building.availableRoomCount ?? 0;
  if (count === 0) return 'availability-none';
  if (count <= 2) return 'availability-limited';
  return 'availability-good';
}

export function getCapacityTypes(building: BuildingResponse): string[] {
  if (!building.rooms || building.rooms.length === 0) return [];
  const capacities = [...new Set(building.rooms.map((r) => r.capacity))].sort((a, b) => a - b);
  return capacities.map((c) => capacityLabel(c));
}
