import { ApplicationResponse } from '../../../../core/services/admin.service';
import { ApplicationFullDetails } from '../../../../core/services/application.service';
import {
  statusClassFor,
  timelineFor,
  timelineIconFor,
  toApplicationResponse,
} from './application-details.util';

describe('application-details.util', () => {
  const application = (changes: Partial<ApplicationResponse>) =>
    ({
      id: 1,
      applicationDate: '2026-09-01T10:00:00',
      updatedAt: '2026-09-05T10:00:00',
      status: 'PENDING',
      ...changes,
    } as ApplicationResponse);

  it('toApplicationResponse_fullDetails_namesTheStudent', () => {
    const response = toApplicationResponse({
      id: 3,
      status: 'PENDING',
      studentProfile: { id: 9, firstName: 'Thandi', lastName: 'Nkosi', email: 't@example.com' },
    } as unknown as ApplicationFullDetails);

    expect(response.studentId).toBe(9);
    expect(response.studentName).toBe('Thandi Nkosi');
    expect(response.studentEmail).toBe('t@example.com');
    expect(response.allocationScore).toBe(0);
  });

  it('timelineFor_approved_addsTheApprovalOnItsUpdateDate', () => {
    const timeline = timelineFor(application({ status: 'APPROVED' }));

    expect(timeline.map((e) => e.status)).toEqual([
      'Application Submitted',
      'Application Approved',
    ]);
    expect(timeline[1].date).toBe('2026-09-05T10:00:00');
  });

  it('timelineFor_rejectedWithoutUpdate_usesTheApplicationDateAndRemarks', () => {
    const timeline = timelineFor(
      application({ status: 'REJECTED', updatedAt: undefined, remarks: 'Incomplete' })
    );

    expect(timeline[1].date).toBe('2026-09-01T10:00:00');
    expect(timeline[1].description).toBe('Incomplete');
  });

  it('timelineFor_changesRequestedWithoutRemarks_explainsWhy', () => {
    const timeline = timelineFor(application({ status: 'CHANGES_REQUESTED' }));

    expect(timeline[1].description).toBe('Changes are needed before the review can continue');
    expect(timeline[1].icon).toBe('edit_note');
  });

  it('timelineFor_eachReviewStatus_isUnderReview', () => {
    expect(timelineFor(application({ status: 'PENDING' }))[1].status).toBe('Under Review');
    expect(timelineFor(application({ status: 'UNDER_REVIEW' }))[1].date).toBe(
      '2026-09-05T10:00:00'
    );
  });

  it('timelineFor_allocated_namesTheBuilding', () => {
    const named = timelineFor(
      application({ status: 'ALLOCATED', preferredBuildingName: 'Liesbeek' })
    );
    const unnamed = timelineFor(application({ status: 'ALLOCATED' }));

    expect(named[1].description).toBe('Room allocation complete. Building: Liesbeek');
    expect(unnamed[1].description).toBe('Room allocation complete. Building: Assigned Building');
  });

  it('timelineFor_otherStatus_isOnlyTheSubmission', () => {
    expect(timelineFor(application({ status: 'EXPIRED' })).length).toBe(1);
  });

  it('statusClassFor_status_mapsToAClass', () => {
    expect(statusClassFor('allocated')).toBe('status-success');
    expect(statusClassFor('Under Review')).toBe('status-warning');
    expect(statusClassFor('REJECTED')).toBe('status-danger');
    expect(statusClassFor('EXPIRED')).toBe('status-default');
  });

  it('timelineIconFor_status_mapsToAnIcon', () => {
    expect(timelineIconFor('Documents Verified')).toBe('fact_check');
    expect(timelineIconFor('Room Allocated')).toBe('home');
    expect(timelineIconFor('Something else')).toBe('info');
  });
});
