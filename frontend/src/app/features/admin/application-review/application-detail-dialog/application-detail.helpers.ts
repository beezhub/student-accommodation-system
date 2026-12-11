import {
  DocumentChecklistItem,
  StudentProfile,
} from '../../../../core/services/application.service';
import { ApplicationStatus } from '../../../../core/models/status.model';

export type DocumentPreviewType = 'pdf' | 'image' | 'unknown';

/** A document status the reviewer has picked but not saved yet. */
export interface DocumentStatusChange {
  documentId: number;
  originalStatus: string;
  newStatus: string;
}

/** What happens next for an application in a status the review dialog has no decision for. */
export function nextStepHint(status: string | undefined): string | null {
  switch (status) {
    case ApplicationStatus.CHANGES_REQUESTED:
      return 'Waiting for the student to make the changes and resubmit.';
    case ApplicationStatus.AWAITING_ALLOCATION:
      return 'Ready for a room. Use Manual or Auto Allocation in the row menu of the list.';
    case ApplicationStatus.ALLOCATED:
      return 'A room is allocated. Manage it from the allocations screen.';
    case ApplicationStatus.CHECKED_IN:
      return 'The student has checked in. The review is complete.';
    case ApplicationStatus.REJECTED:
    case ApplicationStatus.EXPIRED:
    case ApplicationStatus.CANCELLED:
      return 'This application is closed. No further action is possible.';
    default:
      return null;
  }
}

export function checklistIcon(item: DocumentChecklistItem): string {
  switch (item.status) {
    case 'APPROVED':
      return 'check_circle';
    case 'PENDING':
      return 'hourglass_empty';
    case 'REJECTED':
      return 'cancel';
    case 'NOT_UPLOADED':
      return 'cloud_upload';
    default:
      return 'help';
  }
}

export function checklistClass(item: DocumentChecklistItem): string {
  return item.status.toLowerCase().replace('_', '-');
}

/** The checklist with each unsaved document status change applied. */
export function withStatusChanges(
  checklist: DocumentChecklistItem[],
  changes: Map<number, DocumentStatusChange>
): DocumentChecklistItem[] {
  return checklist.map((item) => {
    if (item.documentId) {
      const change = changes.get(item.documentId);
      if (change) {
        return { ...item, status: change.newStatus as typeof item.status };
      }
    }
    return item;
  });
}

export function studentInitials(student: StudentProfile | null): string {
  if (!student) return '?';
  const first = (student.firstName || '').charAt(0);
  const last = (student.lastName || '').charAt(0);
  return (first + last).toUpperCase() || '?';
}

export function formatLongDate(date: string | undefined): string {
  if (!date) return 'N/A';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * How to preview a downloaded document. The Content-Type comes first; the file name extension
 * is the fallback, as the backend may serve application/octet-stream.
 */
export function previewTypeOf(blob: Blob, fileName: string | undefined): DocumentPreviewType {
  const mimeType = blob.type.toLowerCase();
  if (mimeType.includes('pdf')) return 'pdf';
  if (mimeType.startsWith('image/')) return 'image';
  const name = (fileName ?? '').toLowerCase();
  if (name.endsWith('.pdf')) return 'pdf';
  if (/\.(jpe?g|png|gif|webp|bmp|svg)$/.test(name)) return 'image';
  return 'unknown';
}
