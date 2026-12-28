import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModernStatusBadgeComponent } from './modern-status-badge.component';
import { STATUS_BADGE_CONFIGS, statusBadgeConfig } from './modern-status-badge.config';

describe('statusBadgeConfig', () => {
  it('statusBadgeConfig_anyCase_findsTheSameStatus', () => {
    expect(statusBadgeConfig('UNDER_REVIEW')).toBe(STATUS_BADGE_CONFIGS['under_review']);
    expect(statusBadgeConfig('under_review').label).toBe('Under Review');
    expect(statusBadgeConfig('Checked_In').colorClass).toBe('status-approved');
  });

  it('statusBadgeConfig_unknownStatus_showsTheStatusItself', () => {
    expect(statusBadgeConfig('ON_HOLD')).toEqual({
      icon: 'info',
      label: 'ON_HOLD',
      colorClass: 'status-default',
      emoji: '📋',
    });
  });

  it('statusBadgeConfig_emptyStatus_fallsBackToTheDefault', () => {
    expect(statusBadgeConfig('')).toEqual(
      jasmine.objectContaining({ label: '', colorClass: 'status-default' })
    );
  });

  it('configs_everyEntryHasAnIconLabelAndColourClass', () => {
    Object.entries(STATUS_BADGE_CONFIGS).forEach(([status, config]) => {
      expect(config.icon).withContext(status).toBeTruthy();
      expect(config.label).withContext(status).toBeTruthy();
      expect(config.colorClass)
        .withContext(status)
        .toMatch(/^status-/);
    });
  });
});

describe('ModernStatusBadgeComponent', () => {
  let fixture: ComponentFixture<ModernStatusBadgeComponent>;

  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({ imports: [ModernStatusBadgeComponent] });
    fixture = TestBed.createComponent(ModernStatusBadgeComponent);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.modern-badge');
  }

  it('badge_knownStatus_showsIconLabelAndColour', () => {
    const badge = render({ status: 'APPROVED' });

    expect(badge.classList).toContain('status-approved');
    expect(badge.getAttribute('aria-label')).toBe('Status: Approved');
    expect(badge.querySelector('.badge-icon')?.textContent?.trim()).toBe('check_circle');
    expect(badge.querySelector('.badge-label')?.textContent?.trim()).toBe('Approved');
    expect(badge.querySelector('.badge-emoji')).toBeNull();
    expect(badge.querySelector('.badge-pulse')).toBeNull();
  });

  it('badge_emojiSizeAndPulse_followTheInputs', () => {
    const badge = render({ status: 'pending', showEmoji: true, size: 'sm', pulse: true });

    expect(badge.classList).toContain('badge-sm');
    expect(badge.classList).not.toContain('badge-lg');
    expect(badge.querySelector('.badge-emoji')?.textContent?.trim()).toBe('⏳');
    expect(badge.querySelector('.badge-icon')).toBeNull();
    expect(badge.querySelector('.badge-pulse')).not.toBeNull();
  });

  it('badge_largeSize_addsTheLargeClass', () => {
    const badge = render({ status: 'expired', size: 'lg' });

    expect(badge.classList).toContain('badge-lg');
    expect(badge.classList).toContain('status-expired');
  });
});
