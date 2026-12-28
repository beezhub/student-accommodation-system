import { Application } from '../../core/models/application.model';

/** One step of the journey track on the Application card. */
export interface JourneyStep {
  label: string;
  done: boolean;
  active: boolean;
}

/**
 * The application journey, in order, keyed to statuses the backend actually has.
 *
 * <p>The old stepper keyed steps to SUBMITTED and OFFERED, neither of which is a member of the
 * backend enum, and its order array omitted ALLOCATED and CHANGES_REQUESTED. indexOf returned
 * -1 for those, so the moment a student accepted an offer the stepper reset to blank dots
 * (GH-151).
 *
 * <p>There is no Offered step: making an offer creates an allocation and never changes the
 * application status, so an application is never in that state. The Room card already shows an
 * outstanding offer with its countdown and the accept and decline actions.
 *
 * <p>This list is also the ranking used by currentApplicationOf, so the order is stated once.
 */
export const JOURNEY_STAGES: readonly {
  label: string;
  statuses: readonly string[];
}[] = [
  { label: 'Submitted', statuses: ['PENDING'] },
  { label: 'Reviewing', statuses: ['UNDER_REVIEW', 'CHANGES_REQUESTED'] },
  { label: 'Approved', statuses: ['APPROVED'] },
  { label: 'Awaiting', statuses: ['AWAITING_ALLOCATION'] },
  { label: 'Allocated', statuses: ['ALLOCATED'] },
  { label: 'Checked In', statuses: ['CHECKED_IN'] },
];

/** Position in {@link JOURNEY_STAGES}, or -1 for a status that is off the happy path. */
export function stageIndexOf(status: string | undefined): number {
  const s = status?.toUpperCase() ?? '';
  return JOURNEY_STAGES.findIndex((stage) => stage.statuses.includes(s));
}

/** Newest first, by createdAt, falling back to applicationDate when createdAt is missing. */
export function compareByDateDesc(a: Application, b: Application): number {
  const at = a.createdAt
    ? new Date(a.createdAt).getTime()
    : a.applicationDate
    ? new Date(a.applicationDate).getTime()
    : 0;
  const bt = b.createdAt
    ? new Date(b.createdAt).getTime()
    : b.applicationDate
    ? new Date(b.applicationDate).getTime()
    : 0;
  return bt - at;
}

/**
 * The furthest-progressed application wins, most recent breaking a tie.
 *
 * <p>Students sit at the platform tenant, so the tenant filter does not apply and this list
 * spans every company the student has applied to. The old rule put PENDING first, so a stale
 * application with one company outranked a live allocation with another and the Application
 * card contradicted the Room card beside it (GH-151).
 *
 * <p>Ranking comes from JOURNEY_STAGES rather than a second list. Note this deliberately
 * includes CHECKED_IN, unlike the backend duplicate-application check: that omits CHECKED_IN so
 * a checked-in student can apply for the next year, which is a write-side rule and has no
 * bearing on which application to show.
 */
export function currentApplicationOf(applications: Application[]): Application | null {
  if (!applications || applications.length === 0) return null;

  const sorted = [...applications].sort(compareByDateDesc);
  const onTrack = sorted.filter((app) => stageIndexOf(app.status) >= 0);
  if (onTrack.length === 0) {
    return sorted[0];
  }
  return onTrack.sort(
    (a, b) => stageIndexOf(b.status) - stageIndexOf(a.status) || compareByDateDesc(a, b)
  )[0];
}

/** The journey track for an application status: earlier stages done, its own stage active. */
export function journeyStepsFor(status: string | undefined): JourneyStep[] {
  const idx = stageIndexOf(status);
  return JOURNEY_STAGES.map((stage, i) => ({
    label: stage.label,
    done: idx >= 0 && i < idx,
    active: i === idx,
  }));
}

/** The dashboard greeting for an hour of the day, 0 to 23. */
export function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
