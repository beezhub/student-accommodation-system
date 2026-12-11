import { RoomResponse } from '../../../core/services/room.service';

/** The room table's columns, in display order. */
export const ROOM_COLUMNS: readonly string[] = [
  'select',
  'roomNumber',
  'buildingName',
  'capacity',
  'monthlyRate',
  'currentOccupancy',
  'attributes',
  'status',
  'actions',
];

export function getOccupancyText(room: RoomResponse): string {
  if (!room || room.currentOccupancy === undefined || room.capacity === undefined) {
    return '- / -';
  }
  return `${room.currentOccupancy} / ${room.capacity}`;
}

export function getOccupancyClass(room: RoomResponse): string {
  if (
    !room ||
    room.currentOccupancy === undefined ||
    room.capacity === undefined ||
    room.capacity === 0
  ) {
    return 'empty';
  }
  const percentage = (room.currentOccupancy / room.capacity) * 100;
  if (percentage === 0) return 'empty';
  if (percentage < 100) return 'partial';
  return 'full';
}

export function getYearRestrictionTooltip(room: RoomResponse): string {
  const min = room.minYearOfStudy;
  const max = room.maxYearOfStudy;

  if (min && max) {
    return `Year ${min} - ${max} students only`;
  } else if (min) {
    return `Year ${min}+ students only`;
  } else if (max) {
    return `Up to Year ${max} students only`;
  }
  return 'Year of Study Restriction';
}
