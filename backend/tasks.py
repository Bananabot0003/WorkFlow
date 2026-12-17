"""Task API: list (with filters), create, view, edit, delete."""
from flask import Blueprint, jsonify, request

from auth import current_user_id, login_required
from models import PRIORITIES, TASK_STATUSES, Project, Task, db
from pagination import get_page_args, paginate
from validation import (
    clean_choice, clean_date, clean_text, get_json_body, is_valid_id, parse_id,
)

tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")


def user_tasks_query():
    """All tasks that belong to the logged-in user's projects."""
    return Task.query.join(Project).filter(Project.user_id == current_user_id())


def find_user_task(task_id):
    if not is_valid_id(task_id):  # e.g. a 30-digit number in the URL
        return None
    return user_tasks_query().filter(Task.id == task_id).first()


def apply_task_fields(task, data, is_new):
    """Validate fields from `data` and copy them onto `task`.

    Works like apply_project_fields in projects.py. Returns an error
    message, or None if everything is valid.
    """
    if is_new or "project_id" in data:
        project_id = parse_id(data.get("project_id"))
        if project_id is None:
            return "Please choose one of your projects."
        project = Project.query.filter_by(
            id=project_id, user_id=current_user_id()
        ).first()
        if project is None:
            return "Please choose one of your projects."
        task.project = project

    if is_new or "title" in data:
        value, error = clean_text(data.get("title"), "Title", required=True, max_length=200)
        if error:
            return error
        task.title = value

    if is_new or "description" in data:
        value, error = clean_text(data.get("description"), "Description", max_length=2000)
        if error:
            return error
        task.description = value

    if is_new or "priority" in data:
        value, error = clean_choice(data.get("priority", "medium"), "Priority", PRIORITIES)
        if error:
            return error
        task.priority = value

    if is_new or "status" in data:
        value, error = clean_choice(data.get("status", "todo"), "Status", TASK_STATUSES)
        if error:
            return error
        task.set_status(value)

    if is_new or "due_date" in data:
        value, error = clean_date(data.get("due_date"), "Due date")
        if error:
            return error
        task.due_date = value

    return None


@tasks_bp.get("")
@login_required
def list_tasks():
    page, per_page, error = get_page_args()
    if error:
        return jsonify({"error": error}), 400

    query = user_tasks_query()

    # Optional filters: /api/tasks?project_id=3&status=todo&page=2
    project_id = request.args.get("project_id")
    if project_id:
        project_id = parse_id(project_id)
        if project_id is None:
            return jsonify({"error": "project_id must be a number."}), 400
        query = query.filter(Task.project_id == project_id)

    status = request.args.get("status")
    if status:
        if status not in TASK_STATUSES:
            return jsonify({"error": f"status must be one of: {', '.join(TASK_STATUSES)}."}), 400
        query = query.filter(Task.status == status)

    # Unfinished tasks first. Within each group: soonest due date first,
    # tasks without a due date last.
    query = query.order_by(
        Task.status == "done", Task.due_date.is_(None), Task.due_date, Task.id
    )
    tasks, total, pages = paginate(query, page, per_page)
    return jsonify({
        "tasks": [t.to_dict() for t in tasks],
        "page": page,
        "per_page": per_page,
        "total": total,
        "pages": pages,
    })


@tasks_bp.post("")
@login_required
def create_task():
    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    task = Task(status="todo")
    error = apply_task_fields(task, data, is_new=True)
    if error:
        db.session.rollback()
        return jsonify({"error": error}), 400

    db.session.add(task)
    db.session.commit()
    return jsonify(task.to_dict()), 201


@tasks_bp.get("/<int:task_id>")
@login_required
def get_task(task_id):
    task = find_user_task(task_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    return jsonify(task.to_dict())


@tasks_bp.put("/<int:task_id>")
@login_required
def update_task(task_id):
    task = find_user_task(task_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404

    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    error = apply_task_fields(task, data, is_new=False)
    if error:
        db.session.rollback()
        return jsonify({"error": error}), 400

    db.session.commit()
    return jsonify(task.to_dict())


@tasks_bp.delete("/<int:task_id>")
@login_required
def delete_task(task_id):
    task = find_user_task(task_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404

    db.session.delete(task)
    db.session.commit()
    return jsonify({"message": "Task deleted."})
