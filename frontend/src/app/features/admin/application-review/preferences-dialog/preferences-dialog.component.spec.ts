import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { PreferencesDialogComponent } from './preferences-dialog.component';

describe('PreferencesDialogComponent', () => {
  function render(application: object) {
    const dialogRef = { close: jasmine.createSpy('close') };
    TestBed.configureTestingModule({
      imports: [PreferencesDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { application } },
      ],
    });
    const fixture = TestBed.createComponent(PreferencesDialogComponent);
    fixture.detectChanges();
    return { fixture, dialogRef, page: fixture.nativeElement as HTMLElement };
  }

  it('header_responseWithStudentName_showsTheName', () => {
    const { page } = render({ applicationCode: 'APP-1', studentName: 'Thandi Mokoena' });

    const name = page.querySelector('.student-subtitle .name');
    expect(name?.textContent?.trim()).toBe('Thandi Mokoena');
  });

  it('sections_fullPreferences_showScoreAccessibilityAndRequirements', () => {
    const { page } = render({
      applicationCode: 'APP-1',
      preferredBuildingName: 'Block A',
      courseName: 'BSc',
      allocationScore: 85,
      requiresAccessibility: true,
      specialRequirements: 'Ground floor',
    });

    expect(page.querySelector('.score-badge')?.classList).toContain('high');
    expect(page.querySelector('.accessibility-section')).not.toBeNull();
    expect(page.querySelector('.req-box')?.textContent?.trim()).toBe('Ground floor');
    expect(page.textContent).toContain('Block A');
  });

  it('sections_noPreferences_showDefaultsOnly', () => {
    const { page } = render({ applicationCode: 'APP-1' });

    expect(page.querySelector('.score-badge')).toBeNull();
    expect(page.querySelector('.accessibility-section')).toBeNull();
    expect(page.querySelector('.special-req-section')).toBeNull();
    expect(page.textContent).toContain('Any Building');
    expect(page.textContent).toContain('Not specified');
  });

  it('close_closesTheDialog', () => {
    const { fixture, dialogRef } = render({ applicationCode: 'APP-1' });

    fixture.componentInstance.close();

    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('formatDate_handlesAMissingDate', () => {
    const { fixture } = render({ applicationCode: 'APP-1' });

    expect(fixture.componentInstance.formatDate(undefined)).toBe('Not specified');
    expect(fixture.componentInstance.formatDate('2026-01-15')).toContain('2026');
  });
});
