import { DocumentType } from '../../../core/models/document-type.model';
import { DocumentData } from '../../../core/models/document.model';
import {
  DocumentSlot,
  buildSlots,
  formatFileSize,
  slotForType,
  slotPreview,
} from './document-slots';

describe('document-slots', () => {
  const types = [
    { id: '1', name: 'ID Copy', isRequired: true },
    { id: '2', name: 'Bursary Letter' },
  ] as unknown as DocumentType[];

  it('formatFileSize_bytes_isReadable', () => {
    expect(formatFileSize(0)).toBe('0 Bytes');
    expect(formatFileSize(512)).toBe('512 Bytes');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5 MB');
  });

  it('buildSlots_uploadMatchesATypeWhoseIdIsAString_fillsThatSlot', () => {
    const docs = [
      {
        id: 40,
        documentTypeId: 1,
        documentName: 'id.pdf',
        documentStatus: 'APPROVED',
        uploadDate: '2026-09-01',
        fileSize: 2048,
      },
    ] as DocumentData[];

    const [idCopy, bursary] = buildSlots(types, docs);

    expect(idCopy).toEqual(
      jasmine.objectContaining({
        isRequired: true,
        documentId: 40,
        documentName: 'id.pdf',
        status: 'APPROVED',
        uploadDate: '2026-09-01',
        fileSize: '2 KB',
      })
    );
    expect(bursary).toEqual(
      jasmine.objectContaining({ isRequired: false, documentId: null, status: 'NOT_UPLOADED' })
    );
  });

  it('buildSlots_uploadWithoutStatusOrType_isPendingOrIgnored', () => {
    const docs = [
      { id: 41, documentTypeId: 2, documentName: 'b.pdf' },
      { id: 42, documentName: 'loose.pdf' },
    ] as DocumentData[];

    const slots = buildSlots(types, docs);

    expect(slots[1].status).toBe('PENDING');
    expect(slots[1].uploadDate).toBeNull();
    expect(slots[1].fileSize).toBeNull();
    expect(slots[0].documentId).toBeNull();
  });

  it('slotForType_matchesByIdOrByName', () => {
    const slots = [
      { typeId: 1, typeName: 'ID Copy' },
      { typeId: 2, typeName: 'Bursary Letter' },
    ] as DocumentSlot[];

    expect(slotForType(slots, 2, 'anything')?.typeId).toBe(2);
    expect(slotForType(slots, 99, 'id copy')?.typeId).toBe(1);
    expect(slotForType(slots, 99, 'Unknown')).toBeUndefined();
  });

  it('slotPreview_noDocumentName_callsItDocument', () => {
    const slot = { typeName: 'ID Copy', documentName: null, status: 'PENDING' } as DocumentSlot;

    expect(slotPreview(slot, 40)).toEqual({
      id: 40,
      name: 'Document',
      type: 'ID Copy',
      status: 'PENDING',
    });
  });
});
