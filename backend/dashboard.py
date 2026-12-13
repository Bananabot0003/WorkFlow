"""The Today dashboard: due today, overdue, upcoming, and active projects."""
from datetime import date, timedelta

from flask import Blueprint, jsonify

from auth import current_user_id, login_required
from models import Project, Task

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api")

UPCOMING_DAYS = 7


@dashboard_bp.get("/today")
@login_required
def today():
    today_date = date.today()
    upcoming_end = today_date + timedelta(days=UPCOMING_DAYS)

    # Only unfinished tasks belong on the dashboard.
    open_tasks = (
        Task.query.join(Project)
        .filter(Project.user_id == current_user_id())
        .filter(Task.status != "done")
        .filter(Task.due_date.is_not(None))
        .order_by(Task.due_date, Task.id)
        .all()
    )

    active_projects = (
        Project.query.filter_by(user_id=current_user_id(), status="active")
        .order_by(Project.name)
        .all()
    )

    return jsonify({
        "date": today_date.isoformat(),
        "overdue": [t.to_dict() for t in open_tasks if t.due_date < today_date],
        "due_today": [t.to_dict() for t in open_tasks if t.due_date == today_date],
        "upcoming": [
            t.to_dict() for t in open_tasks
            if today_date < t.due_date <= upcoming_end
        ],
        "active_projects": [p.to_dict() for p in active_projects],
    })
