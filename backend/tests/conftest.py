import os
import sys

import pytest
from sqlalchemy import create_engine, inspect

# Let tests import app.py, models.py, etc. from the backend folder.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app  # noqa: E402
from models import db  # noqa: E402


def check_test_database(url):
    """Return a problem message if `url` is not safe to run tests on, else None.

    The tests delete all tables after each test, so the database must be
    named as a test database and must not already contain WorkFlow tables.
    """
    engine = create_engine(url)
    try:
        name = os.path.basename(engine.url.database or "")
        if "test" not in name.lower():
            return f"the database name '{name}' does not contain 'test'."
        existing = set(inspect(engine).get_table_names()) & set(db.metadata.tables)
        if existing:
            return f"it already has WorkFlow tables: {', '.join(sorted(existing))}."
    finally:
        engine.dispose()
    return None


def pytest_sessionstart(session):
    """Before any test runs, refuse an unsafe TEST_DATABASE_URL."""
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        problem = check_test_database(url)
        if problem:
            pytest.exit(f"Refusing to use TEST_DATABASE_URL: {problem} "
                        "Use a new, empty test database.", returncode=1)


@pytest.fixture
def db_path(tmp_path):
    return str(tmp_path / "test.db")


@pytest.fixture
def app(db_path):
    # Tests normally use a new, empty SQLite file. To run them against
    # PostgreSQL, set TEST_DATABASE_URL to an empty TEST database.
    # Its tables are deleted after every test, so never use real data.
    test_database_url = os.environ.get("TEST_DATABASE_URL")
    app = create_app({
        "TESTING": True,
        "SECRET_KEY": "test",
        "SQLALCHEMY_DATABASE_URI": test_database_url or "sqlite:///" + db_path,
    })
    yield app
    if test_database_url:
        with app.app_context():
            db.session.remove()
            db.drop_all()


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
