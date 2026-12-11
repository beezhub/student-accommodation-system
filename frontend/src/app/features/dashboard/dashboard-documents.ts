import { DocumentData, DocumentPreview } from '../../core/models/document.model';

/** One row of the Documents card. */
export interface UploadedDocumentRow {
  name: string;
  date: string;
  status: string;
}

export function documentRowOf(doc: DocumentData): UploadedDocumentRow {
  return { name: doc.documentName, date: doc.uploadDate, status: doc.documentStatus };
}

/**
 * The DTO field is documentName; the viewer reads `name`. Passing the DTO straight through left
 * the viewer with no name at all (GH-158).
 */
export function documentPreviewOf(document: DocumentData): DocumentPreview {
  return {
    id: document.id,
    name: document.documentName,
    type: document.documentTypeName,
    uploadDate: document.uploadDate,
    status: document.documentStatus,
  };
}
