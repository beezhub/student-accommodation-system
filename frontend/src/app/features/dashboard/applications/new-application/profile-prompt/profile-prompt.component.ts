import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Shown in place of the application form while the profile lacks details every company needs
 * (#592). In place of it, because what is typed in the form is lost on the way to the profile.
 */
@Component({
  selector: 'app-profile-prompt',
  templateUrl: './profile-prompt.component.html',
  styleUrls: ['./profile-prompt.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule, MatButtonModule, MatIconModule],
})
export class ProfilePromptComponent {
  @Input({ required: true }) missing: string[] = [];
}
