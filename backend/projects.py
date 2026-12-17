"""Project API: list, create, view, edit, delete."""
from flask import Blueprint, jsonify, request

from auth import current_user_id, login_required
from models import PRIORITIES, PROJECT_STATUSES, Project, db
from pagination import get_page_args, paginate
from validation import clean_choice, clean_date, clean_text, get_json_body, is_valid_id

projects_bp = Blueprint("projects", __name__, url_prefix="/api/projects")


def user_projects_query():
    """The logged-in user's projects, sorted by name (then id, so the
    order never changes between pages)."""
    return Project.query.filter_by(user_id=current_user_id()).order_by(
        db.func.lower(Project.name), Project.id
    )


def find_user_project(project_id):
    """Return the project only if it belongs to the logged-in user."""
    if not is_valid_id(project_id):  # e.g. a 30-digit number in the URL
        return None
    return Project.query.filter_by(id=project_id, user_id=current_user_id()).first()


def apply_project_fields(project, data, is_new):
    """Validate fields from `data` and copy them onto `project`.

    When creating (is_new=True) every field is checked, using defaults for
    missing ones. When editing, only fields present in `data` are changed.
    Returns an error message, or None if everything is valid.
    """
    if is_new or "name" in data:
        value, error = clean_text(data.get("name"), "Name", required=True, max_length=100)
        if error:
            return error
        project.name = value

    if is_new or "description" in data:
        value, error = clean_text(data.get("description"), "Description", max_length=2000)
        if error:
            return error
        project.description = value

    if is_new or "priority" in data:
        value, error = clean_choice(data.get("priority", "medium"), "Priority", PRIORITIES)
        if error:
            return error
        project.priority = value

    if is_new or "status" in data:
        value, error = clean_choice(data.get("status", "active"), "Status", PROJECT_STATUSES)
        if error:
            return error
        project.status = value

    if is_new or "due_date" in data:
        value, error = clean_date(data.get("due_date"), "Due date")
        if error:
            return error
        project.due_date = value

    return None


@projects_bp.get("")
@login_required
def list_projects():
    page, per_page, error = get_page_args()
    if error:
        return jsonify({"error": error}), 400

    projects, total, pages = paginate(user_projects_query(), page, per_page)
    return jsonify({
        "projects": [p.to_dict() for p in projects],
        "page": page,
        "per_page": per_page,
        "total": total,
        "pages": pages,
    })


@projects_bp.get("/options")
@login_required
def project_options():
    """Every project's id and name, for drop-down menus. Not paginated,
    because a menu has to offer all of the user's projects."""
    projects = user_projects_query().all()
    return jsonify([{"id": p.id, "name": p.name} for p in projects])


@projects_bp.post("")
@login_required
def create_project():
    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    project = Project(user_id=current_user_id())
    error = apply_project_fields(project, data, is_new=True)
    if error:
        return jsonify({"error": error}), 400

    db.session.add(project)
    db.session.commit()
    return jsonify(project.to_dict()), 201


@projects_bp.get("/<int:project_id>")
@login_required
def get_project(project_id):
    project = find_user_project(project_id)
    if project is None:
        return jsonify({"error": "Project not found."}), 404

    result = project.to_dict()
    result["tasks"] = [t.to_dict() for t in sorted(project.tasks, key=lambda t: t.sort_key())]
    return jsonify(result)


@projects_bp.put("/<int:project_id>")
@login_required
def update_project(project_id):
    project = find_user_project(project_id)
    if project is None:
        return jsonify({"error": "Project not found."}), 404

    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    error = apply_project_fields(project, data, is_new=False)
    if error:
        db.session.rollback()  # undo any fields already changed
        return jsonify({"error": error}), 400

    db.session.commit()
    return jsonify(project.to_dict())


@projects_bp.delete("/<int:project_id>")
@login_required
def delete_project(project_id):
    project = find_user_project(project_id)
    if project is None:
        return jsonify({"error": "Project not found."}), 404

    db.session.delete(project)  # its tasks are deleted too (cascade)
    db.session.commit()
    return jsonify({"message": "Project deleted."})
