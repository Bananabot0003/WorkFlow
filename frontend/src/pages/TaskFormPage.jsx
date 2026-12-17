import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { LABELS, PRIORITIES, TASK_STATUSES } from '../labels'
import { ErrorMessage, Loading } from '../components/Message'

// Used for both "New task" (/tasks/new) and "Edit task" (/tasks/:id/edit).
export default function TaskFormPage() {
  const { id } = useParams()
  const isEditing = Boolean(id)
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const returnTo = location.state?.from || '/tasks'

  // All of the user's projects (id and name) for the Project menu.
  const { data: projects, error: projectsError } = useApi('/projects/options')
  const [form, setForm] = useState({
    title: '',
    project_id: searchParams.get('project') || '',
    description: '',
    priority: 'medium',
    status: 'todo',
    due_date: '',
  })
  const [loadingTask, setLoadingTask] = useState(isEditing)
  const [loadError, setLoadError] = useState('') // task missing or not ours
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // When editing, load the existing task into the form.
  useEffect(() => {
    if (!isEditing) return
    api(`/tasks/${id}`)
      .then((task) => {
        setForm({
          title: task.title,
          project_id: String(task.project_id),
          description: task.description,
          priority: task.priority,
          status: task.status,
          due_date: task.due_date || '',
        })
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoadingTask(false))
  }, [id, isEditing])

  // If no project has been chosen yet, default to the first one in the list.
  const projectId = form.project_id || (projects && projects.length > 0 ? String(projects[0].id) : '')

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!form.title.trim()) {
      setError('Title is required.')
      return
    }
    if (!projectId) {
      setError('Please choose a project.')
      return
    }
    setError('')
    setSaving(true)
    const body = { ...form, project_id: Number(projectId) }
    try {
      if (isEditing) {
        await api(`/tasks/${id}`, { method: 'PUT', body })
      } else {
        await api('/tasks', { method: 'POST', body })
      }
      navigate(returnTo)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  // If the task (or the project list) couldn't be loaded, show only the
  // error. An empty form here would be confusing and could not be saved.
  if (loadError || projectsError) {
    return (
      <>
        <ErrorMessage message={loadError || projectsError} />
        <Link to={returnTo}>← Go back</Link>
      </>
    )
  }

  if (loadingTask || !projects) return <Loading />

  if (projects.length === 0) {
    return (
      <>
        <h1>New task</h1>
        <p>Every task belongs to a project. <Link to="/projects/new" state={{ from: '/tasks/new' }}>Create a project</Link> first.</p>
      </>
    )
  }

  return (
    <>
      <h1>{isEditing ? 'Edit task' : 'New task'}</h1>
      <form onSubmit={handleSubmit} className="form" noValidate>
        <ErrorMessage message={error} />
        <label>
          Title *
          <input name="title" value={form.title} onChange={updateField} maxLength={200} autoFocus />
        </label>
        <label>
          Project *
          <select name="project_id" value={projectId} onChange={updateField}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label>
          Description
          <textarea name="description" value={form.description} onChange={updateField} rows={4} maxLength={2000} />
        </label>
        <div className="form-row">
          <label>
            Priority
            <select name="priority" value={form.priority} onChange={updateField}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{LABELS[p]}</option>)}
            </select>
          </label>
          <label>
            Status
            <select name="status" value={form.status} onChange={updateField}>
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}
            </select>
          </label>
          <label>
            Due date
            <input name="due_date" type="date" value={form.due_date} onChange={updateField} />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create task'}
          </button>
          <Link to={returnTo}>Cancel</Link>
        </div>
      </form>
    </>
  )
}
