import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { LABELS, PRIORITIES, PROJECT_STATUSES } from '../labels'
import { ErrorMessage, Loading } from '../components/Message'

// Used for both "New project" (/projects/new) and "Edit project" (/projects/:id/edit).
export default function ProjectFormPage() {
  const { id } = useParams()
  const isEditing = Boolean(id)
  const navigate = useNavigate()
  const location = useLocation()

  const [form, setForm] = useState({
    name: '',
    description: '',
    priority: 'medium',
    status: 'active',
    due_date: '',
  })
  const [loading, setLoading] = useState(isEditing)
  const [loadError, setLoadError] = useState('') // project missing or not ours
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEditing) return
    api(`/projects/${id}`)
      .then((project) => {
        setForm({
          name: project.name,
          description: project.description,
          priority: project.priority,
          status: project.status,
          due_date: project.due_date || '',
        })
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false))
  }, [id, isEditing])

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!form.name.trim()) {
      setError('Name is required.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const project = isEditing
        ? await api(`/projects/${id}`, { method: 'PUT', body: form })
        : await api('/projects', { method: 'POST', body: form })
      // After creating, go to the new project; after editing, go back.
      navigate(isEditing ? location.state?.from || `/projects/${id}` : `/projects/${project.id}`)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  if (loading) return <Loading />

  // If the project couldn't be loaded, show only the error, not an empty form.
  if (loadError) {
    return (
      <>
        <ErrorMessage message={loadError} />
        <Link to={location.state?.from || '/projects'}>← Go back</Link>
      </>
    )
  }

  return (
    <>
      <h1>{isEditing ? 'Edit project' : 'New project'}</h1>
      <form onSubmit={handleSubmit} className="form" noValidate>
        <ErrorMessage message={error} />
        <label>
          Name *
          <input name="name" value={form.name} onChange={updateField} maxLength={100} autoFocus />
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
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}
            </select>
          </label>
          <label>
            Due date
            <input name="due_date" type="date" value={form.due_date} onChange={updateField} />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create project'}
          </button>
          <Link to={location.state?.from || '/projects'}>Cancel</Link>
        </div>
      </form>
    </>
  )
}
