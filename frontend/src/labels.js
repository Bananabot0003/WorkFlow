// Shared labels and date helpers. Values match the backend (models.py).

export const PRIORITIES = ['low', 'medium', 'high']
export const TASK_STATUSES = ['todo', 'in_progress', 'done']
export const PROJECT_STATUSES = ['active', 'on_hold', 'completed']

export const LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
}

// Today's date as 'YYYY-MM-DD' in the user's local time zone.
export function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// '2026-12-12' -> 'Dec 12' (adds the year if it isn't this year).
export function formatDate(isoDate) {
  if (!isoDate) return ''
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const options = { month: 'short', day: 'numeric' }
  if (year !== new Date().getFullYear()) options.year = 'numeric'
  return date.toLocaleDateString(undefined, options)
}

export function isOverdue(task) {
  return task.status !== 'done' && task.due_date && task.due_date < todayString()
}
