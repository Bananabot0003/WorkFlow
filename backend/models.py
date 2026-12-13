"""Database models for WorkFlow.

Relationships:
    User 1 ── * Project 1 ── * Task

A task does not store a user_id. We find a task's owner by following
task.project.user_id. Deleting a project deletes its tasks, and deleting
a user deletes their projects (cascade="all, delete-orphan").
"""
from datetime import date

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

PRIORITIES = ["low", "medium", "high"]
PROJECT_STATUSES = ["active", "on_hold", "completed"]
TASK_STATUSES = ["todo", "in_progress", "done"]


class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(30), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)

    projects = db.relationship(
        "Project", backref="user", cascade="all, delete-orphan"
    )

    def to_dict(self):
        # Never include password_hash in API responses.
        return {"id": self.id, "username": self.username, "email": self.email}


class Project(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, default="")
    priority = db.Column(db.String(10), nullable=False, default="medium")
    status = db.Column(db.String(20), nullable=False, default="active")
    due_date = db.Column(db.Date, nullable=True)

    tasks = db.relationship(
        "Task", backref="project", cascade="all, delete-orphan"
    )

    def progress(self):
        """Return (completed_count, total_count, percent)."""
        total = len(self.tasks)
        completed = len([t for t in self.tasks if t.status == "done"])
        percent = round(completed / total * 100) if total > 0 else 0
        return completed, total, percent

    def to_dict(self):
        completed, total, percent = self.progress()
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description or "",
            "priority": self.priority,
            "status": self.status,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "task_count": total,
            "completed_count": completed,
            "progress": percent,
        }


class Task(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project.id"), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, default="")
    priority = db.Column(db.String(10), nullable=False, default="medium")
    status = db.Column(db.String(20), nullable=False, default="todo")
    due_date = db.Column(db.Date, nullable=True)
    completion_date = db.Column(db.Date, nullable=True)

    def set_status(self, new_status):
        """Change status and keep completion_date in sync with it."""
        if new_status == "done" and self.status != "done":
            self.completion_date = date.today()
        elif new_status != "done":
            self.completion_date = None
        self.status = new_status

    def sort_key(self):
        """Unfinished tasks first, then by due date (no date last)."""
        return (self.status == "done", self.due_date or date.max, self.id)

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "project_name": self.project.name if self.project else None,
            "title": self.title,
            "description": self.description or "",
            "priority": self.priority,
            "status": self.status,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "completion_date": (
                self.completion_date.isoformat() if self.completion_date else None
            ),
        }
