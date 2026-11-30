import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ContactInfoService } from '../../../core/services/contact-info.service';
import { RoleService } from '../../../core/services/role.service';
import { telHref } from '../../../core/models/contact-info.model';

/**
 * The terms of service students accept at signup, alongside the privacy policy (#559). Public and
 * laid out like the privacy policy page, whose stylesheet it shares, so the two read as one set.
 */
@Component({
  selector: 'app-terms-of-service',
  standalone: true,
  imports: [RouterModule, MatIconModule],
  templateUrl: './terms-of-service.component.html',
  styleUrls: ['../privacy-policy/privacy-policy.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermsOfServiceComponent {
  /** undefined while loading, null when the details could not be loaded. */
  readonly contact = toSignal(inject(ContactInfoService).getContactInfo(), {
    initialValue: undefined,
  });
  readonly telHref = telHref;

  readonly back = inject(RoleService).isStudent()
    ? { link: '/dashboard', label: 'Back to dashboard' }
    : { link: '/home', label: 'Back to home' };
}
