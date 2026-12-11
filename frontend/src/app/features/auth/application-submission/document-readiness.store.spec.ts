import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { BuildingResponse } from '../../../core/services/building.service';
import { DocumentService } from '../../../core/services/document.service';
import { DocumentTypeService } from '../../../core/services/document-type.service';
import { DocumentReadinessStore } from './document-readiness.store';

describe('DocumentReadinessStore', () => {
  const buildings = [
    { id: 5, tenantId: 3 },
    { id: 6, tenantId: 4 },
  ] as BuildingResponse[];

  let documentService: jasmine.SpyObj<DocumentService>;
  let documentTypeService: jasmine.SpyObj<DocumentTypeService>;
  let store: DocumentReadinessStore;

  beforeEach(() => {
    documentService = jasmine.createSpyObj('DocumentService', ['getUploadedDocuments']);
    documentTypeService = jasmine.createSpyObj('DocumentTypeService', ['getRequiredDocumentTypes']);
    documentTypeService.getRequiredDocumentTypes.and.returnValue(
      of([
        { id: '1', name: 'ID Copy' },
        { id: '2', name: 'Bursary Letter' },
        { id: '3', name: 'Proof of Registration' },
      ]) as never
    );
    documentService.getUploadedDocuments.and.returnValue(
      of([{ typeName: 'ID COPY' }, { documentTypeName: 'bursary letter' }]) as never
    );
    TestBed.configureTestingModule({
      providers: [
        DocumentReadinessStore,
        { provide: DocumentService, useValue: documentService },
        { provide: DocumentTypeService, useValue: documentTypeService },
      ],
    });
    store = TestBed.inject(DocumentReadinessStore);
  });

  it('load_uploadsNamedEitherWay_matchByNameIgnoringCase', () => {
    store.load();

    expect(store.requiredTypes().map((t) => t.id)).toEqual([1, 2, 3]);
    expect(store.isUploaded('Id Copy')).toBeTrue();
    expect(store.isUploaded('Bursary Letter')).toBeTrue();
    expect(store.missing().map((t) => t.name)).toEqual(['Proof of Registration']);
    expect(store.hasAll).toBeFalse();
    expect(store.loading()).toBeFalse();
  });

  it('load_everythingUploaded_hasAll', () => {
    documentService.getUploadedDocuments.and.returnValue(
      of([
        { name: 'id copy' },
        { name: 'bursary letter' },
        { name: 'proof of registration' },
      ]) as never
    );

    store.load();

    expect(store.hasAll).toBeTrue();
  });

  it('load_fails_stopsLoadingAndKeepsTheChecklist', () => {
    documentService.getUploadedDocuments.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500 }))
    );

    store.load();

    expect(store.loading()).toBeFalse();
    expect(store.requiredTypes()).toEqual([]);
  });

  it('followPicks_firstBuildingOfANewCompany_loadsItsTypes', () => {
    store.followPicks([6, 5], buildings);

    expect(store.tenantId).toBe(4);
    expect(documentTypeService.getRequiredDocumentTypes).toHaveBeenCalledOnceWith(4);
  });

  it('followPicks_sameCompany_doesNotLoadAgain', () => {
    store.tenantId = 3;

    store.followPicks([5], buildings);

    expect(documentTypeService.getRequiredDocumentTypes).not.toHaveBeenCalled();
  });

  it('followPicks_unknownBuilding_loadsTheDefaultTypes', () => {
    store.tenantId = 3;

    store.followPicks([99], buildings);

    expect(store.tenantId).toBeNull();
    expect(documentTypeService.getRequiredDocumentTypes).toHaveBeenCalledOnceWith(undefined);
  });

  it('followPicks_nothingPicked_loadsTheDefaultTypes', () => {
    store.tenantId = 3;

    store.followPicks([], buildings);

    expect(store.tenantId).toBeNull();
    expect(documentTypeService.getRequiredDocumentTypes).toHaveBeenCalledOnceWith(undefined);
  });
});
