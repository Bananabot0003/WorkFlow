export default function ProgressBar({ project }) {
  return (
    <div className="progress">
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={project.progress}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label={`${project.name} progress`}
      >
        <div className="progress-fill" style={{ width: `${project.progress}%` }} />
      </div>
      <span className="progress-text">
        {project.completed_count}/{project.task_count} done · {project.progress}%
      </span>
    </div>
  )
}
