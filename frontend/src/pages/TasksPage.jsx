import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useApi } from '../api'
import { LABELS, TASK_STATUSES } from '../labels'
import { ErrorMessage, Loading } from '../components/Message'
import Pagination from '../components/Pagination'
import TaskList from '../components/TaskList'

export default function TasksPage() {
  // Filters and the page number live in the URL (e.g.
  // /tasks?project=2&status=todo&page=2) so they survive a page refresh
  // and the back button.
  const [searchParams, setSearchParams] = useSearchParams()
  const projectFilter = searchParams.get('project') || ''
  const statusFilter = searchParams.get('status') || ''
  const page = Number(searchParams.get('page')) || 1

  const query = new URLSearchParams()
  if (projectFilter) query.set('project_id', projectFilter)
  if (statusFilter) query.set('status', statusFilter)
  query.set('page', page)

  // data = { tasks: [...], page, per_page, total, pages }
  const { data, loading, error, reload } = useApi(`/tasks?${query}`)
  const { data: projects } = useApi('/projects/options')
  const tasks = data ? data.tasks : null

  function changeFilter(name, value) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(name, value)
    else next.delete(name)
    next.delete('page') // new filters start again on page 1
    setSearchParams(next)
  }

  function changePage(newPage) {
    const next = new URLSearchParams(searchParams) // keeps the filters
    next.set('page', newPage)
    setSearchParams(next)
  }

  // If this page is now past the end (for example after deleting the
  // last task on it), go to the last page instead.
  if (data && data.pages > 0 && data.page > data.pages) {
    const lastPage = new URLSearchParams(searchParams)
    lastPage.set('page', data.pages)
    return <Navigate to={`/tasks?${lastPage}`} replace />
  }

  const hasFilters = projectFilter || statusFilter

  return (
    <>
      <header className="page-header">
        <h1>Tasks</h1>
        <div className="header-actions">
          <Link
            className="button"
            to={projectFilter ? `/tasks/new?project=${projectFilter}` : '/tasks/new'}
            state={{ from: `/tasks?${searchParams}` }}
          >
            + New task
          </Link>
        </div>
      </header>

      <div className="filters">
        <label>
          Project
          <select value={projectFilter} onChange={(e) => changeFilter('project', e.target.value)}>
            <option value="">All projects</option>
            {(projects || []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={statusFilter} onChange={(e) => changeFilter('status', e.target.value)}>
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{LABELS[s]}</option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="link-button" onClick={() => setSearchParams({})}>
            Clear filters
          </button>
        )}
      </div>

      <ErrorMessage message={error} />
      {loading && !tasks && <Loading />}
      {tasks && (
        <TaskList
          tasks={tasks}
          onChanged={reload}
          emptyText={hasFilters ? 'No tasks match these filters.' : 'No tasks yet.'}
        />
      )}
      <Pagination data={data} itemName="tasks" onPageChange={changePage} />
    </>
  )
}
