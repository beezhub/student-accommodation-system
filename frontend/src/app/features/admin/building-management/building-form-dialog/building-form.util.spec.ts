import { BuildingResponse } from '../../../../core/services/building.service';
import {
  BuildingFormValue,
  displayAddress,
  editFormValue,
  toBuildingRequest,
} from './building-form.util';

const formValue = (over: Partial<BuildingFormValue>): BuildingFormValue => ({
  name: 'North Hall',
  address: '1 Main Road',
  placeId: 'EiQz',
  latitude: -26.25,
  longitude: 27.85,
  totalFloors: 5,
  description: 'Near campus',
  institutionIds: [3],
  ...over,
});

describe('building form helpers', () => {
  it('displayAddress_suggestionTextOrNothing_returnsTheText', () => {
    expect(displayAddress({ placeId: 'EiQz', displayName: '32 Tsutsube' })).toBe('32 Tsutsube');
    expect(displayAddress('typed')).toBe('typed');
    expect(displayAddress(null)).toBe('');
  });

  it('editFormValue_building_copiesItsFieldsAndInstitutionIds', () => {
    const building = {
      id: 7,
      name: 'North Hall',
      address: '1 Main Road',
      placeId: 'EiQz',
      latitude: -26.25,
      longitude: 27.85,
      totalFloors: 5,
      description: 'Near campus',
      institutions: [{ id: 3 }, { id: 4 }],
    } as unknown as BuildingResponse;

    expect(editFormValue(building)).toEqual({
      name: 'North Hall',
      address: '1 Main Road',
      placeId: 'EiQz',
      latitude: -26.25,
      longitude: 27.85,
      totalFloors: 5,
      description: 'Near campus',
      institutionIds: [3, 4],
    });
  });

  it('editFormValue_noInstitutions_usesAnEmptyList', () => {
    const building = { id: 7, name: 'North Hall' } as BuildingResponse;

    expect(editFormValue(building).institutionIds).toEqual([]);
  });

  it('toBuildingRequest_typedAddress_sendsItAsTyped', () => {
    expect(toBuildingRequest(formValue({}))).toEqual({
      name: 'North Hall',
      address: '1 Main Road',
      placeId: 'EiQz',
      latitude: -26.25,
      longitude: 27.85,
      totalFloors: 5,
      description: 'Near campus',
      institutionIds: [3],
    });
  });

  it('toBuildingRequest_pickedSuggestion_sendsItsText', () => {
    const address = { placeId: 'EiQz', displayName: '32 Tsutsube Street' };

    expect(toBuildingRequest(formValue({ address })).address).toBe('32 Tsutsube Street');
  });

  it('toBuildingRequest_tenantIdInTheForm_leavesItOut', () => {
    expect(toBuildingRequest(formValue({ tenantId: 5 })).tenantId).toBeUndefined();
  });
});
