import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { formatDate } from '../labels'
import { PriorityBadge, StatusBadge } from '../components/Badges'
import { ErrorMessage, Loading } from '../components/Message'
import ProgressBar from '../components/ProgressBar'
import TaskList from '../components/TaskList'

export default function ProjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: project, loading, error, reload } = useApi(`/projects/${id}`)
  const [actionError, setActionError] = useState('')

  async function deleteProject() {
    const message = `Delete project "${project.name}" and its ${project.task_count} task(s)? This cannot be undone.`
    if (!window.confirm(message)) return
    try {
      await api(`/projects/${id}`, { method: 'DELETE' })
      navigate('/projects')
    } catch (err) {
      setActionError(err.message)
    }
  }

  if (loading && !project) return <Loading />
  if (error && !project) {
    return (
      <>
        <ErrorMessage message={error} />
        <Link to="/projects">← Back to projects</Link>
      </>
    )
  }

  const here = `/projects/${id}`
  return (
    <>
      <Link to="/projects" className="back-link">← Projects</Link>
      <header className="page-header">
        <div>
          <h1>{project.name}</h1>
          <div className="meta">
            <StatusBadge status={project.status} />
            <PriorityBadge priority={project.priority} />
            {project.due_date && <span>Due {formatDate(project.due_date)}</span>}
          </div>
        </div>
        <div className="header-actions">
          <Link className="button" to={`/tasks/new?project=${id}`} state={{ from: here }}>+ Add task</Link>
          <Link className="button secondary" to={`/projects/${id}/edit`} state={{ from: here }}>Edit</Link>
          <button type="button" className="button secondary danger" onClick={deleteProject}>Delete</button>
        </div>
      </header>

      <ErrorMessage message={error || actionError} />
      {project.description && <p className="description">{project.description}</p>}
      <ProgressBar project={project} />

      <section>
        <h2>Tasks</h2>
        <TaskList
          tasks={project.tasks}
          onChanged={reload}
          showProject={false}
          emptyText="No tasks in this project yet."
        />
      </section>
    </>
  )
}
