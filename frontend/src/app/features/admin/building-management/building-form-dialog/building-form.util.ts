import { BuildingRequest, BuildingResponse } from '../../../../core/services/building.service';
import { AddressSuggestion } from '../../../../core/services/geocoding.service';

/** The building form's value. The address is a suggestion object while one is being picked. */
export type BuildingFormValue = Omit<BuildingRequest, 'address'> & {
  address?: string | AddressSuggestion | null;
};

/** Shows a picked suggestion by its text and a typed address as it is. */
export function displayAddress(suggestion: AddressSuggestion | string | null): string {
  if (!suggestion) return '';
  if (typeof suggestion === 'string') return suggestion;
  return suggestion.displayName;
}

/** The form values an edit starts from. */
export function editFormValue(building: BuildingResponse): Partial<BuildingFormValue> {
  return {
    name: building.name,
    address: building.address,
    placeId: building.placeId,
    latitude: building.latitude,
    longitude: building.longitude,
    totalFloors: building.totalFloors,
    description: building.description,
    institutionIds: building.institutions?.map((i) => i.id) || [],
  };
}

/** The request the form describes, without tenantId: only the caller knows whether to send it. */
export function toBuildingRequest(formValue: BuildingFormValue): BuildingRequest {
  return {
    name: formValue.name,
    address:
      typeof formValue.address === 'object' && formValue.address
        ? formValue.address.displayName
        : (formValue.address as string | undefined),
    placeId: formValue.placeId,
    latitude: formValue.latitude,
    longitude: formValue.longitude,
    totalFloors: formValue.totalFloors,
    description: formValue.description,
    institutionIds: formValue.institutionIds,
  };
}
