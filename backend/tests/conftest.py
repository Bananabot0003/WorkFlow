import os
import sys

import pytest

# Let tests import app.py, models.py, etc. from the backend folder.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app  # noqa: E402


@pytest.fixture
def db_path(tmp_path):
    return str(tmp_path / "test.db")


@pytest.fixture
def app(db_path):
    return create_app({
        "TESTING": True,
        "SECRET_KEY": "test",
        "SQLALCHEMY_DATABASE_URI": "sqlite:///" + db_path,
    })


@pytest.fixture
def client(app):
    return app.test_client()


def register(client, username="alice", password="password123"):
    return client.post("/api/auth/register", json={
        "username": username,
        "email": f"{username}@example.com",
        "password": password,
    })


def make_project(client, **fields):
    data = {"name": "Test Project"}
    data.update(fields)
    return client.post("/api/projects", json=data)


def make_task(client, project_id, **fields):
    data = {"title": "Test Task", "project_id": project_id}
    data.update(fields)
    return client.post("/api/tasks", json=data)
