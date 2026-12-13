import { Link } from 'react-router-dom'
import { useApi } from '../api'
import { formatDate } from '../labels'
import { PriorityBadge } from '../components/Badges'
import { ErrorMessage, Loading } from '../components/Message'
import ProgressBar from '../components/ProgressBar'
import TaskList from '../components/TaskList'

export default function TodayPage() {
  const { data, loading, error, reload } = useApi('/today')

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Today</h1>
          {data && <p className="muted">{formatLongDate(data.date)}</p>}
        </div>
        <div className="header-actions">
          <Link className="button" to="/tasks/new" state={{ from: '/' }}>+ New task</Link>
          <Link className="button secondary" to="/projects/new" state={{ from: '/' }}>+ New project</Link>
        </div>
      </header>

      <ErrorMessage message={error} />
      {loading && !data && <Loading />}

      {data && (
        <>
          {data.overdue.length > 0 && (
            <section>
              <h2 className="overdue">Overdue ({data.overdue.length})</h2>
              <TaskList tasks={data.overdue} onChanged={reload} />
            </section>
          )}

          <section>
            <h2>Due today ({data.due_today.length})</h2>
            <TaskList tasks={data.due_today} onChanged={reload} emptyText="Nothing due today." />
          </section>

          <section>
            <h2>Upcoming · next 7 days ({data.upcoming.length})</h2>
            <TaskList tasks={data.upcoming} onChanged={reload} emptyText="No upcoming deadlines." />
          </section>

          <section>
            <h2>Active projects ({data.active_projects.length})</h2>
            {data.active_projects.length === 0 ? (
              <p className="muted">
                No active projects. <Link to="/projects/new" state={{ from: '/' }}>Create one</Link>
              </p>
            ) : (
              <ul className="item-list">
                {data.active_projects.map((project) => (
                  <li key={project.id} className="project-row">
                    <div className="project-main">
                      <Link to={`/projects/${project.id}`} className="item-title">{project.name}</Link>
                      <div className="meta">
                        <PriorityBadge priority={project.priority} />
                        {project.due_date && <span>Due {formatDate(project.due_date)}</span>}
                      </div>
                    </div>
                    <ProgressBar project={project} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  )
}

function formatLongDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  })
}
