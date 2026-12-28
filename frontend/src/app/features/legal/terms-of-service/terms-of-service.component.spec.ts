import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { TermsOfServiceComponent } from './terms-of-service.component';
import { ContactInfoService } from '../../../core/services/contact-info.service';
import { RoleService } from '../../../core/services/role.service';
import { ContactInfo } from '../../../core/models/contact-info.model';

describe('TermsOfServiceComponent', () => {
  let contact$: Subject<ContactInfo | null>;
  let isStudent: boolean;

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      imports: [TermsOfServiceComponent],
      providers: [
        provideRouter([]),
        { provide: ContactInfoService, useValue: { getContactInfo: () => contact$ } },
        { provide: RoleService, useValue: { isStudent: () => isStudent } },
      ],
    });
    const fixture = TestBed.createComponent(TermsOfServiceComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    contact$ = new Subject<ContactInfo | null>();
    isStudent = false;
  });

  it('render_always_showsTheTermsAndWhoRunsBeeZhub', () => {
    const el = render();

    expect(el.querySelector('h1')?.textContent).toContain('Terms of Service');
    expect(el.textContent).toContain('Beezhub (Pty) Ltd');
    expect(el.textContent).toContain('Consumer Protection Act');
    const headings = Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.trim());
    expect(headings).toEqual(
      jasmine.arrayContaining(['What BeeZhub does', 'Your account', 'Contact us'])
    );
  });

  it('render_always_setsTheMinimumAgeAt18', () => {
    const el = render();

    expect(el.textContent).toContain('You must be 18 or older to create a BeeZhub account.');
  });

  it('render_always_linksToThePrivacyPolicy', () => {
    const el = render();

    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
  });

  it('contact_loaded_showsTheSupportEmail', () => {
    const el = render();
    contact$.next({ email: 'help@example.co.za', phone: null });
    TestBed.tick();

    expect(el.querySelector<HTMLAnchorElement>('a.contact-value')?.getAttribute('href')).toBe(
      'mailto:help@example.co.za'
    );
  });

  it('back_signedInStudent_goesToTheDashboard', () => {
    isStudent = true;
    const el = render();

    expect(el.querySelector('a.back-link')?.getAttribute('href')).toBe('/dashboard');
  });
});
