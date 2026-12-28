import { DocumentType } from '../../../core/models/document-type.model';
import { DocumentData, DocumentPreview } from '../../../core/models/document.model';

/** Merged view of a document type slot: either empty or populated by an uploaded document. */
export interface DocumentSlot {
  typeId: number;
  typeName: string;
  isRequired: boolean;
  documentId: number | null;
  documentName: string | null;
  status: 'NOT_UPLOADED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  uploadDate: string | null;
  fileSize: string | null;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/** One slot per document type, filled with the uploaded document of that type if there is one. */
export function buildSlots(types: DocumentType[], uploadedDocs: DocumentData[]): DocumentSlot[] {
  // Index uploaded docs by documentTypeId. Coerce to Number: the document-type
  // API returns ids as strings while the documents API returns them as numbers.
  const docByTypeId = new Map<number, DocumentData>();
  for (const doc of uploadedDocs) {
    const key = doc.documentTypeId != null ? Number(doc.documentTypeId) : null;
    if (key != null) {
      docByTypeId.set(key, doc);
    }
  }

  // Build a slot per document type
  return types.map((type) => {
    const uploaded = docByTypeId.get(Number(type.id));
    if (uploaded) {
      return {
        typeId: type.id,
        typeName: type.name,
        isRequired: type.isRequired ?? false,
        documentId: uploaded.id,
        documentName: uploaded.documentName,
        status: (uploaded.documentStatus as DocumentSlot['status']) ?? 'PENDING',
        uploadDate: uploaded.uploadDate ?? null,
        fileSize: uploaded.fileSize ? formatFileSize(uploaded.fileSize) : null,
      } as DocumentSlot;
    }
    return {
      typeId: type.id,
      typeName: type.name,
      isRequired: type.isRequired ?? false,
      documentId: null,
      documentName: null,
      status: 'NOT_UPLOADED',
      uploadDate: null,
      fileSize: null,
    } as DocumentSlot;
  });
}

/** The slot for a document type, matched by id or, failing that, by name ignoring case. */
export function slotForType(
  slots: DocumentSlot[],
  typeId: number,
  typeName: string
): DocumentSlot | undefined {
  const name = typeName.toLowerCase();
  return slots.find((s) => s.typeId === typeId || s.typeName.toLowerCase() === name);
}

/** What the viewer shows for an uploaded slot. */
export function slotPreview(slot: DocumentSlot, documentId: number): DocumentPreview {
  return {
    id: documentId,
    name: slot.documentName ?? 'Document',
    type: slot.typeName,
    status: slot.status,
  };
}
