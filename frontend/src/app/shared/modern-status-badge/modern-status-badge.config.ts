/** How the status badge shows one status: its icon, label, colour class and optional emoji. */
export interface StatusConfig {
  icon: string;
  label: string;
  colorClass: string;
  emoji?: string;
}

/** Badge settings per status, keyed by the lower-case status name. */
export const STATUS_BADGE_CONFIGS: Record<string, StatusConfig> = {
  approved: {
    icon: 'check_circle',
    label: 'Approved',
    colorClass: 'status-approved',
    emoji: '✅',
  },
  pending: {
    icon: 'schedule',
    label: 'Pending',
    colorClass: 'status-pending',
    emoji: '⏳',
  },
  rejected: {
    icon: 'cancel',
    label: 'Rejected',
    colorClass: 'status-rejected',
    emoji: '❌',
  },
  verified: {
    icon: 'verified',
    label: 'Verified',
    colorClass: 'status-verified',
    emoji: '✔️',
  },
  available: {
    icon: 'check_circle_outline',
    label: 'Available',
    colorClass: 'status-available',
    emoji: '🏠',
  },
  occupied: {
    icon: 'person',
    label: 'Occupied',
    colorClass: 'status-occupied',
    emoji: '👤',
  },
  full: {
    icon: 'block',
    label: 'Full',
    colorClass: 'status-full',
    emoji: '🚫',
  },
  maintenance: {
    icon: 'build',
    label: 'Maintenance',
    colorClass: 'status-maintenance',
    emoji: '🔧',
  },
  active: {
    icon: 'radio_button_checked',
    label: 'Active',
    colorClass: 'status-active',
    emoji: '🟢',
  },
  inactive: {
    icon: 'radio_button_unchecked',
    label: 'Inactive',
    colorClass: 'status-inactive',
    emoji: '⚪',
  },
  allocated: {
    icon: 'assignment_turned_in',
    label: 'Allocated',
    colorClass: 'status-allocated',
    emoji: '✅',
  },
  awaiting_allocation: {
    icon: 'hourglass_empty',
    label: 'Awaiting Allocation',
    colorClass: 'status-awaiting_allocation',
    emoji: '⏳',
  },
  expired: {
    icon: 'timer_off',
    label: 'Expired',
    colorClass: 'status-expired',
    emoji: '⏰',
  },
  cancelled: {
    icon: 'cancel',
    label: 'Cancelled',
    colorClass: 'status-neutral',
    emoji: '🚫',
  },
  check_in_expired: {
    icon: 'event_busy',
    label: 'Check-In Expired',
    colorClass: 'status-check-in-expired',
    emoji: '🚫',
  },
  under_review: {
    icon: 'rate_review',
    label: 'Under Review',
    colorClass: 'status-warning',
    emoji: '👀',
  },
  changes_requested: {
    icon: 'edit_note',
    label: 'Changes Requested',
    colorClass: 'status-changes',
    emoji: '⚠️',
  },
  withdrawn: {
    icon: 'undo',
    label: 'Withdrawn',
    colorClass: 'status-neutral',
    emoji: '↩️',
  },
  checked_in: {
    icon: 'meeting_room',
    label: 'Checked In',
    colorClass: 'status-approved',
    emoji: '🔑',
  },
  offered: {
    icon: 'local_offer',
    label: 'Offer Sent',
    colorClass: 'status-info',
    emoji: '📩',
  },
  accepted: {
    icon: 'check_circle',
    label: 'Accepted',
    colorClass: 'status-approved',
    emoji: '✅',
  },
  declined: {
    icon: 'thumb_down',
    label: 'Declined',
    colorClass: 'status-neutral',
    emoji: '👎',
  },
  completed: {
    icon: 'task_alt',
    label: 'Completed',
    colorClass: 'status-neutral',
    emoji: '🏁',
  },
  terminated: {
    icon: 'block',
    label: 'Terminated',
    colorClass: 'status-rejected',
    emoji: '🛑',
  },
  submitted: {
    icon: 'send',
    label: 'Submitted',
    colorClass: 'status-info',
    emoji: '📤',
  },
};

/** The badge settings for a status in any case; an unknown status shows as itself. */
export function statusBadgeConfig(status: string): StatusConfig {
  const statusLower = (status || 'unknown').toLowerCase();
  return (
    STATUS_BADGE_CONFIGS[statusLower] || {
      icon: 'info',
      label: status,
      colorClass: 'status-default',
      emoji: '📋',
    }
  );
}
