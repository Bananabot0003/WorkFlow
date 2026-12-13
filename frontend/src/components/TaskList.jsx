import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api'
import { LABELS, TASK_STATUSES, formatDate, isOverdue } from '../labels'
import { PriorityBadge } from './Badges'
import { ErrorMessage } from './Message'

/**
 * A list of tasks with a completion checkbox, quick status change,
 * edit link, and delete button. Calls onChanged() after any change so
 * the parent page can reload its data.
 */
export default function TaskList({ tasks, onChanged, showProject = true, emptyText = 'No tasks.' }) {
  const location = useLocation()
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null) // task currently being saved

  async function updateTask(task, changes) {
    setError('')
    setBusyId(task.id)
    try {
      await api(`/tasks/${task.id}`, { method: 'PUT', body: changes })
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return
    setError('')
    setBusyId(task.id)
    try {
      await api(`/tasks/${task.id}`, { method: 'DELETE' })
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (tasks.length === 0) {
    return <p className="muted">{emptyText}</p>
  }

  return (
    <>
      <ErrorMessage message={error} />
      <ul className="item-list">
        {tasks.map((task) => (
          <li key={task.id} className={`task-row ${task.status === 'done' ? 'is-done' : ''}`}>
            <input
              type="checkbox"
              checked={task.status === 'done'}
              disabled={busyId === task.id}
              onChange={() => updateTask(task, { status: task.status === 'done' ? 'todo' : 'done' })}
              aria-label={`Mark "${task.title}" as ${task.status === 'done' ? 'not done' : 'done'}`}
            />
            <div className="task-main">
              <span className="task-title">{task.title}</span>
              <div className="meta">
                <PriorityBadge priority={task.priority} />
                {showProject && (
                  <Link to={`/projects/${task.project_id}`}>{task.project_name}</Link>
                )}
                {task.due_date && (
                  <span className={isOverdue(task) ? 'overdue' : ''}>
                    {isOverdue(task) ? 'Overdue · ' : 'Due '}
                    {formatDate(task.due_date)}
                  </span>
                )}
                {task.completion_date && (
                  <span>Completed {formatDate(task.completion_date)}</span>
                )}
              </div>
            </div>
            <div className="row-actions">
              <select
                value={task.status}
                disabled={busyId === task.id}
                onChange={(e) => updateTask(task, { status: e.target.value })}
                aria-label={`Status of "${task.title}"`}
                className={`status-select status-${task.status}`}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{LABELS[s]}</option>
                ))}
              </select>
              <Link to={`/tasks/${task.id}/edit`} state={{ from: location.pathname + location.search }}>
                Edit
              </Link>
              <button
                type="button"
                className="link-button danger"
                disabled={busyId === task.id}
                onClick={() => deleteTask(task)}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
