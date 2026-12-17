import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { formatDate } from '../labels'
import { PriorityBadge, StatusBadge } from '../components/Badges'
import { ErrorMessage, Loading } from '../components/Message'
import Pagination from '../components/Pagination'
import ProgressBar from '../components/ProgressBar'

export default function ProjectsPage() {
  // The page number lives in the URL (/projects?page=2).
  const [searchParams, setSearchParams] = useSearchParams()
  const page = Number(searchParams.get('page')) || 1

  // data = { projects: [...], page, per_page, total, pages }
  const { data, loading, error, reload } = useApi(`/projects?page=${page}`)
  const projects = data ? data.projects : null
  const [actionError, setActionError] = useState('')
  const here = `/projects?page=${page}` // where Edit/New return to

  function changePage(newPage) {
    setSearchParams({ page: newPage })
  }

  async function deleteProject(project) {
    const message = `Delete project "${project.name}" and its ${project.task_count} task(s)? This cannot be undone.`
    if (!window.confirm(message)) return
    setActionError('')
    try {
      await api(`/projects/${project.id}`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setActionError(err.message)
    }
  }

  // If this page is now past the end (for example after deleting the
  // last project on it), go to the last page instead.
  if (data && data.pages > 0 && data.page > data.pages) {
    return <Navigate to={`/projects?page=${data.pages}`} replace />
  }

  return (
    <>
      <header className="page-header">
        <h1>Projects</h1>
        <div className="header-actions">
          <Link className="button" to="/projects/new" state={{ from: here }}>+ New project</Link>
        </div>
      </header>

      <ErrorMessage message={error || actionError} />
      {loading && !projects && <Loading />}

      {projects && projects.length === 0 && (
        <p className="muted">You don't have any projects yet. Create one to start adding tasks.</p>
      )}

      {projects && projects.length > 0 && (
        <ul className="item-list">
          {projects.map((project) => (
            <li key={project.id} className="project-row">
              <div className="project-main">
                <Link to={`/projects/${project.id}`} className="item-title">{project.name}</Link>
                <div className="meta">
                  <StatusBadge status={project.status} />
                  <PriorityBadge priority={project.priority} />
                  {project.due_date && <span>Due {formatDate(project.due_date)}</span>}
                </div>
              </div>
              <ProgressBar project={project} />
              <div className="row-actions">
                <Link to={`/projects/${project.id}/edit`} state={{ from: here }}>Edit</Link>
                <button type="button" className="link-button danger" onClick={() => deleteProject(project)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination data={data} itemName="projects" onPageChange={changePage} />
    </>
  )
}
