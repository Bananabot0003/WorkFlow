import { LABELS } from '../labels'

// Colored dot + word, e.g. "● High". Color comes from CSS (.priority-high).
export function PriorityBadge({ priority }) {
  return <span className={`priority priority-${priority}`}>{LABELS[priority]}</span>
}

// Small colored label, e.g. "In progress".
export function StatusBadge({ status }) {
  return <span className={`status status-${status}`}>{LABELS[status]}</span>
}
