export interface ApplicationDetailDialogData {
  applicationId: number;
}

export interface ApplicationDetailDialogResult {
  action: 'closed' | 'saved' | 'allocated' | 'rejected';
  applicationId: number;
  newStatus?: string;
}
