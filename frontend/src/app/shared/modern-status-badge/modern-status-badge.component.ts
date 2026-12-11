import { Component, input, computed, ChangeDetectionStrategy } from '@angular/core';

import { MatIconModule } from '@angular/material/icon';
import { statusBadgeConfig } from './modern-status-badge.config';

export type StatusType =
  | 'approved'
  | 'APPROVED'
  | 'pending'
  | 'PENDING'
  | 'rejected'
  | 'REJECTED'
  | 'verified'
  | 'VERIFIED'
  | 'available'
  | 'AVAILABLE'
  | 'occupied'
  | 'OCCUPIED'
  | 'maintenance'
  | 'MAINTENANCE'
  | 'full'
  | 'FULL'
  | 'active'
  | 'ACTIVE'
  | 'inactive'
  | 'INACTIVE'
  | 'allocated'
  | 'ALLOCATED'
  | 'awaiting_allocation'
  | 'AWAITING_ALLOCATION'
  | 'under_review'
  | 'UNDER_REVIEW'
  | 'changes_requested'
  | 'CHANGES_REQUESTED'
  | 'withdrawn'
  | 'WITHDRAWN'
  | 'checked_in'
  | 'CHECKED_IN'
  | 'offered'
  | 'OFFERED'
  | 'accepted'
  | 'ACCEPTED'
  | 'declined'
  | 'DECLINED'
  | 'completed'
  | 'COMPLETED'
  | 'terminated'
  | 'TERMINATED'
  | 'submitted'
  | 'SUBMITTED'
  | string;

@Component({
  selector: 'app-modern-status-badge',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [class]="'modern-badge ' + config().colorClass"
      [class.badge-sm]="size() === 'sm'"
      [class.badge-lg]="size() === 'lg'"
      role="status"
      [attr.aria-label]="'Status: ' + config().label"
    >
      @if (showEmoji() && config().emoji) {
      <span class="badge-emoji">{{ config().emoji }}</span>
      } @else {
      <mat-icon class="badge-icon">{{ config().icon }}</mat-icon>
      }
      <span class="badge-label">{{ config().label }}</span>
      @if (pulse()) {
      <span class="badge-pulse"></span>
      }
    </div>
  `,
  styleUrls: ['./modern-status-badge.component.scss'],
})
export class ModernStatusBadgeComponent {
  status = input.required<StatusType>();
  size = input<'sm' | 'md' | 'lg'>('md');
  showEmoji = input<boolean>(false);
  pulse = input<boolean>(false);

  config = computed(() => statusBadgeConfig(this.status()));
}
