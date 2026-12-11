import { Badge, getToneForStatus } from '../ui/Badge';
import { EmptyState } from '../ui/States';

const ACTIVITY_LABELS = {
  CLAIM_SUBMITTED: 'Claim Submitted',
  CLAIM_STATUS_CHANGED: 'Status Updated',
  ADDITIONAL_INFO_REQUESTED: 'Information Requested',
  CUSTOMER_RESPONDED: 'Customer Responded',
  CLAIM_APPROVED: 'Claim Approved',
  CLAIM_REJECTED: 'Claim Rejected',
  CLAIM_CANCELLATION_REQUESTED: 'Cancellation Requested',
  CLAIM_CANCELLED: 'Claim Cancelled',
  SERVICE_CENTER_ASSIGNED: 'Service Center Assigned',
  SERVICE_ASSIGNMENT_ACCEPTED: 'Assignment Accepted',
  SERVICE_ASSIGNMENT_DECLINED: 'Assignment Declined',
  INSPECTION_RECORDED: 'Inspection Recorded',
  REPAIR_STATUS_UPDATED: 'Repair Status Updated',
  SERVICE_REPORT_SUBMITTED: 'Final Service Report',
  CLAIM_RESOLVED: 'Claim Resolved',
  CLAIM_CLOSED: 'Claim Closed',
};

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ClaimTimeline({ activities = [] }) {
  if (!activities || activities.length === 0) {
    return (
      <EmptyState
        icon="timeline"
        title="No claim activities yet"
        description="Events and status updates for this claim will appear in chronological order."
      />
    );
  }

  return (
    <ol className="relative space-y-gutter-md before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-outline">
      {activities.map((item) => (
        <li key={item.id} className="relative pl-8">
          <span
            className="absolute left-[6px] top-1.5 w-[11px] h-[11px] rounded-full bg-primary border-2 border-surface-card"
            aria-hidden="true"
          />
          <div className="bg-surface-elevated/60 border border-outline-subtle rounded p-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-title text-title-sm text-on-surface">
                  {ACTIVITY_LABELS[item.activityType] || item.activityType}
                </span>
                {item.newStatus && (
                  <Badge tone={getToneForStatus(item.newStatus)}>
                    {item.previousStatus ? `${item.previousStatus} → ${item.newStatus}` : item.newStatus}
                  </Badge>
                )}
              </div>
              <span className="font-mono text-label-sm text-on-surface-muted">
                {formatDateTime(item.createdAt)}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface mt-1">{item.description}</p>
            {(item.actorName || item.actorRole) && (
              <p className="font-label text-label-sm text-on-surface-muted mt-1.5">
                Recorded by {item.actorName || 'System'} ({item.actorRole || 'system'})
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
