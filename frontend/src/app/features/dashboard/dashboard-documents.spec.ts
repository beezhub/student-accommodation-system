import { DocumentData } from '../../core/models/document.model';
import { documentPreviewOf, documentRowOf } from './dashboard-documents';

describe('dashboard-documents', () => {
  const doc = {
    id: 4,
    documentName: 'id.pdf',
    documentTypeName: 'ID Copy',
    uploadDate: '2026-09-01',
    documentStatus: 'APPROVED',
  } as DocumentData;

  it('documentRowOf_document_mapsNameDateAndStatus', () => {
    expect(documentRowOf(doc)).toEqual({ name: 'id.pdf', date: '2026-09-01', status: 'APPROVED' });
  });

  it('documentPreviewOf_document_givesTheViewerAName', () => {
    expect(documentPreviewOf(doc)).toEqual({
      id: 4,
      name: 'id.pdf',
      type: 'ID Copy',
      uploadDate: '2026-09-01',
      status: 'APPROVED',
    });
  });
});
