import { Application } from '../../core/models/application.model';
import {
  compareByDateDesc,
  currentApplicationOf,
  greetingFor,
  journeyStepsFor,
  stageIndexOf,
} from './dashboard-journey';

describe('dashboard-journey', () => {
  const application = (status: string, createdAt?: string, applicationDate?: string) =>
    ({ id: 1, status, createdAt, applicationDate } as unknown as Application);

  it('stageIndexOf_statusInAnyCase_findsItsStage', () => {
    expect(stageIndexOf('pending')).toBe(0);
    expect(stageIndexOf('CHANGES_REQUESTED')).toBe(1);
    expect(stageIndexOf('CHECKED_IN')).toBe(5);
  });

  it('stageIndexOf_offThePath_isMinusOne', () => {
    expect(stageIndexOf('REJECTED')).toBe(-1);
    expect(stageIndexOf(undefined)).toBe(-1);
  });

  it('compareByDateDesc_noCreatedAt_fallsBackToApplicationDate', () => {
    const older = application('PENDING', undefined, '2026-01-01');
    const newer = application('PENDING', '2026-02-01T00:00:00');
    const undated = application('PENDING');

    expect([older, undated, newer].sort(compareByDateDesc)).toEqual([newer, older, undated]);
  });

  it('currentApplicationOf_empty_isNull', () => {
    expect(currentApplicationOf([])).toBeNull();
  });

  it('currentApplicationOf_furthestStage_winsOverANewerApplication', () => {
    const allocated = application('ALLOCATED', '2026-01-01T00:00:00');
    const pending = application('PENDING', '2026-03-01T00:00:00');

    expect(currentApplicationOf([pending, allocated])).toBe(allocated);
  });

  it('currentApplicationOf_onlyClosed_returnsTheNewest', () => {
    const rejected = application('REJECTED', '2026-01-01T00:00:00');
    const expired = application('EXPIRED', '2026-03-01T00:00:00');

    expect(currentApplicationOf([rejected, expired])).toBe(expired);
  });

  it('journeyStepsFor_approved_marksEarlierDoneAndApprovedActive', () => {
    const steps = journeyStepsFor('APPROVED');

    expect(steps.map((s) => s.done)).toEqual([true, true, false, false, false, false]);
    expect(steps.map((s) => s.active)).toEqual([false, false, true, false, false, false]);
  });

  it('journeyStepsFor_offThePath_marksNothing', () => {
    const steps = journeyStepsFor('CANCELLED');

    expect(steps.some((s) => s.done || s.active)).toBeFalse();
  });

  it('greetingFor_hour_picksTheGreeting', () => {
    expect(greetingFor(0)).toBe('Good morning');
    expect(greetingFor(11)).toBe('Good morning');
    expect(greetingFor(12)).toBe('Good afternoon');
    expect(greetingFor(16)).toBe('Good afternoon');
    expect(greetingFor(17)).toBe('Good evening');
  });
});
