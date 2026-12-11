import { ApplicationResponse } from '../../../../core/services/admin.service';
import { ApplicationFullDetails } from '../../../../core/services/application.service';

/** One event on the application's timeline. */
export interface TimelineEvent {
  date: string;
  status: string;
  description: string;
  icon: string;
}

/** Maps ApplicationFullDetails to the ApplicationResponse structure, for compatibility. */
export function toApplicationResponse(fullDetails: ApplicationFullDetails): ApplicationResponse {
  return {
    id: fullDetails.id,
    applicationCode: fullDetails.applicationCode,
    applicationDate: fullDetails.applicationDate,
    status: fullDetails.status,
    remarks: fullDetails.remarks,
    studentId: fullDetails.studentProfile.id,
    studentName: `${fullDetails.studentProfile.firstName} ${fullDetails.studentProfile.lastName}`,
    studentEmail: fullDetails.studentProfile.email,
    // Optional fields
    preferredBuildingName: fullDetails.preferredBuildingName,
    preferredBuildings: fullDetails.preferredBuildings,
    requiresAccessibility: fullDetails.requiresAccessibility,
    specialRequirements: fullDetails.specialRequirements,
    courseName: fullDetails.courseName,
    allocationScore: 0,
    createdAt: fullDetails.createdAt,
    updatedAt: fullDetails.updatedAt,
  } as ApplicationResponse;
}

/** The submission, then one event for the application's current status. */
export function timelineFor(application: ApplicationResponse): TimelineEvent[] {
  const timeline: TimelineEvent[] = [];

  // Application submitted
  timeline.push({
    date: application.applicationDate,
    status: 'Application Submitted',
    description: 'Your application has been received and is being processed',
    icon: 'send',
  });

  // Status-based timeline events
  const changedOn = application.updatedAt || application.applicationDate;
  if (application.status === 'APPROVED') {
    timeline.push({
      date: changedOn,
      status: 'Application Approved',
      description: 'Your application has been approved',
      icon: 'check_circle',
    });
  } else if (application.status === 'REJECTED') {
    timeline.push({
      date: changedOn,
      status: 'Application Rejected',
      description: application.remarks || 'Your application has been rejected',
      icon: 'cancel',
    });
  } else if (application.status === 'PENDING') {
    timeline.push({
      date: new Date().toISOString(),
      status: 'Under Review',
      description: 'Application is being reviewed by the housing team',
      icon: 'hourglass_empty',
    });
  } else if (application.status === 'UNDER_REVIEW') {
    timeline.push({
      date: changedOn,
      status: 'Under Review',
      description: 'Application is being reviewed by the housing team',
      icon: 'hourglass_empty',
    });
  } else if (application.status === 'CHANGES_REQUESTED') {
    timeline.push({
      date: changedOn,
      status: 'Changes Requested',
      description: application.remarks || 'Changes are needed before the review can continue',
      icon: 'edit_note',
    });
  } else if (application.status === 'ALLOCATED') {
    timeline.push({
      date: changedOn,
      status: 'Room Allocated',
      description: `Room allocation complete. Building: ${
        application.preferredBuildingName || 'Assigned Building'
      }`,
      icon: 'home',
    });
  }
  return timeline;
}

export function statusClassFor(status: string): string {
  switch (status.toUpperCase()) {
    case 'VERIFIED':
    case 'APPROVED':
    case 'ALLOCATED':
      return 'status-success';
    case 'PENDING':
    case 'UNDER REVIEW':
      return 'status-warning';
    case 'REJECTED':
      return 'status-danger';
    default:
      return 'status-default';
  }
}

export function timelineIconFor(status: string): string {
  const statusLower = status.toLowerCase();
  if (statusLower.includes('submitted')) return 'send';
  if (statusLower.includes('verified')) return 'fact_check';
  if (statusLower.includes('review')) return 'hourglass_empty';
  if (statusLower.includes('approved')) return 'check_circle';
  if (statusLower.includes('rejected')) return 'cancel';
  if (statusLower.includes('allocated')) return 'home';
  return 'info';
}
