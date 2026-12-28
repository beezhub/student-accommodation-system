import {
  DocumentChecklistItem,
  StudentProfile,
} from '../../../../core/services/application.service';
import {
  DocumentStatusChange,
  previewTypeOf,
  studentInitials,
  withStatusChanges,
} from './application-detail.helpers';

function item(documentId: number | undefined, status: string): DocumentChecklistItem {
  return {
    documentTypeId: documentId ?? 0,
    type: 'Type',
    status: status as DocumentChecklistItem['status'],
    documentId,
    isRequired: true,
  } as DocumentChecklistItem;
}

describe('application detail helpers', () => {
  it('previewTypeOf_prefersTheContentTypeThenTheExtension', () => {
    const blob = (type: string) => new Blob(['x'], { type });

    expect(previewTypeOf(blob('application/PDF'), 'a.png')).toBe('pdf');
    expect(previewTypeOf(blob('image/webp'), undefined)).toBe('image');
    expect(previewTypeOf(blob(''), 'scan.jpeg')).toBe('image');
    expect(previewTypeOf(blob(''), 'scan.svg')).toBe('image');
    expect(previewTypeOf(blob(''), 'Form.PDF')).toBe('pdf');
    expect(previewTypeOf(blob(''), undefined)).toBe('unknown');
  });

  it('withStatusChanges_appliesOnlyChangedDocumentsAndKeepsTheInput', () => {
    const checklist = [item(1, 'PENDING'), item(2, 'PENDING'), item(undefined, 'NOT_UPLOADED')];
    const changes = new Map<number, DocumentStatusChange>([
      [2, { documentId: 2, originalStatus: 'PENDING', newStatus: 'APPROVED' }],
    ]);

    const result = withStatusChanges(checklist, changes);

    expect(result.map((c) => c.status)).toEqual(['PENDING', 'APPROVED', 'NOT_UPLOADED']);
    expect(result[0]).toBe(checklist[0]);
    expect(checklist[1].status).toBe('PENDING');
  });

  it('studentInitials_usesWhatTheProfileHas', () => {
    expect(studentInitials({ firstName: 'thandi' } as StudentProfile)).toBe('T');
    expect(studentInitials({} as StudentProfile)).toBe('?');
  });
});
