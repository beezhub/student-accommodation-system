import { BuildingResponse } from '../../../core/services/building.service';
import {
  countActiveFilters,
  displayBuilding,
  filterFormConfig,
  matchBuildings,
  scoreClass,
  scoreRingStyle,
  statusIcon,
  toSearchDate,
  toSearchFilters,
} from './application-review.helpers';

describe('application review helpers', () => {
  it('filterFormConfig_startsOnPendingWithEveryOtherFilterEmpty', () => {
    const config = filterFormConfig();

    expect(config['status']).toEqual(['PENDING']);
    expect(Object.keys(config).length).toBe(9);
    Object.entries(config)
      .filter(([key]) => key !== 'status')
      .forEach(([key, value]) => expect(value).withContext(key).toEqual(['']));
  });

  it('countActiveFilters_countsEveryFilledFilterIncludingInstitutionAndIntake', () => {
    expect(countActiveFilters({})).toBe(0);
    expect(countActiveFilters({ status: '', institutionId: 4, intakeId: 2 })).toBe(2);
    expect(
      countActiveFilters({
        applicationCode: 'A',
        studentName: 'B',
        status: 'PENDING',
        allocationStatus: 'PENDING',
        preferredBuilding: 'Block A',
        startDate: '2026-01-01',
        endDate: '2026-02-01',
        institutionId: 1,
        intakeId: 1,
      })
    ).toBe(9);
  });

  it('toSearchDate_formatsAPickedDateInLocalTimeAndKeepsAString', () => {
    expect(toSearchDate(new Date(2026, 8, 3))).toBe('2026-09-03');
    expect(toSearchDate('2026-01-31')).toBe('2026-01-31');
    expect(toSearchDate('')).toBe('');
  });

  it('toSearchFilters_leavesEmptyFiltersOut', () => {
    expect(
      toSearchFilters(
        {
          applicationCode: '',
          status: 'PENDING',
          allocationStatus: '',
          preferredBuilding: '',
          startDate: '',
          institutionId: '',
          intakeId: 3,
        },
        1,
        20
      )
    ).toEqual({
      applicationCode: '',
      studentName: undefined,
      status: 'PENDING',
      allocationStatus: undefined,
      preferredBuilding: undefined,
      startDate: undefined,
      endDate: undefined,
      institutionId: undefined,
      intakeId: 3,
      page: 1,
      size: 20,
    });
  });

  it('toSearchFilters_pickedBuildingIsSentByName', () => {
    const filters = toSearchFilters(
      { preferredBuilding: { name: 'Hall B' } as BuildingResponse },
      0,
      20
    );

    expect(filters.preferredBuilding).toBe('Hall B');
  });

  it('matchBuildings_matchesPartOfTheNameIgnoringCase', () => {
    const buildings = [{ name: 'Block A' }, { name: 'Hall B' }] as BuildingResponse[];

    expect(matchBuildings(buildings, 'LOCK').map((b) => b.name)).toEqual(['Block A']);
    expect(matchBuildings(buildings, '').length).toBe(2);
    expect(displayBuilding(null as unknown as BuildingResponse)).toBe('');
  });

  it('scoreHelpers_coverTheBoundaries', () => {
    expect(scoreClass(80)).toBe('score-high');
    expect(scoreClass(50)).toBe('score-medium');
    expect(scoreClass(49)).toBe('score-low');
    expect(scoreRingStyle(150)['--score-pct']).toBe('100');
    expect(scoreRingStyle(-5)['--score-pct']).toBe('0');
    expect(statusIcon('UNDER_REVIEW')).toBe('help');
  });
});
