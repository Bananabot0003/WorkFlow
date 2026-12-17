from datetime import date, timedelta

from app import create_app
from conftest import make_project, make_task, register


def test_project_crud(client):
    register(client)
    res = make_project(client, name="Garden", priority="high", due_date="2030-01-15")
    assert res.status_code == 201
    project = res.get_json()
    assert project["status"] == "active"
    assert project["progress"] == 0

    res = client.put(f"/api/projects/{project['id']}", json={"name": "Garden v2", "status": "on_hold"})
    assert res.status_code == 200
    assert res.get_json()["name"] == "Garden v2"
    assert res.get_json()["priority"] == "high"  # unchanged fields kept

    assert len(client.get("/api/projects").get_json()["projects"]) == 1
    assert client.delete(f"/api/projects/{project['id']}").status_code == 200
    assert client.get(f"/api/projects/{project['id']}").status_code == 404


def test_project_invalid_input(client):
    register(client)
    assert make_project(client, name="   ").status_code == 400
    assert make_project(client, priority="urgent").status_code == 400
    assert make_project(client, status="whatever").status_code == 400
    assert make_project(client, due_date="15/01/2030").status_code == 400
    assert make_project(client, name="x" * 101).status_code == 400

    pid = make_project(client).get_json()["id"]
    res = client.put(f"/api/projects/{pid}", json={"name": "New", "priority": "bad"})
    assert res.status_code == 400
    # The valid name must not be saved when another field is invalid.
    assert client.get(f"/api/projects/{pid}").get_json()["name"] == "Test Project"


def test_task_crud_and_completion(client):
    register(client)
    pid = make_project(client).get_json()["id"]

    res = make_task(client, pid, priority="high", due_date="2030-02-01")
    assert res.status_code == 201
    task = res.get_json()
    assert task["status"] == "todo"
    assert task["completion_date"] is None

    res = client.put(f"/api/tasks/{task['id']}", json={"status": "done"})
    assert res.get_json()["completion_date"] == date.today().isoformat()

    res = client.put(f"/api/tasks/{task['id']}", json={"status": "todo"})
    assert res.get_json()["completion_date"] is None

    res = client.put(f"/api/tasks/{task['id']}", json={"title": "Renamed", "priority": "low"})
    assert res.get_json()["title"] == "Renamed"

    assert client.delete(f"/api/tasks/{task['id']}").status_code == 200
    assert client.get(f"/api/tasks/{task['id']}").status_code == 404


def test_task_invalid_input(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    assert make_task(client, pid, title="").status_code == 400
    assert make_task(client, pid, status="finished").status_code == 400
    assert make_task(client, pid, due_date="tomorrow").status_code == 400
    assert make_task(client, 9999).status_code == 400  # project doesn't exist
    assert client.post("/api/tasks", json={"title": "No project"}).status_code == 400
    assert client.get("/api/tasks").get_json()["tasks"] == []  # nothing half-saved


def test_progress_and_cascade_delete(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    t1 = make_task(client, pid).get_json()["id"]
    make_task(client, pid)
    make_task(client, pid)
    make_task(client, pid)
    client.put(f"/api/tasks/{t1}", json={"status": "done"})

    project = client.get(f"/api/projects/{pid}").get_json()
    assert project["task_count"] == 4
    assert project["completed_count"] == 1
    assert project["progress"] == 25
    assert len(project["tasks"]) == 4

    client.delete(f"/api/projects/{pid}")
    assert client.get("/api/tasks").get_json()["tasks"] == []


def test_filter_tasks(client):
    register(client)
    p1 = make_project(client, name="One").get_json()["id"]
    p2 = make_project(client, name="Two").get_json()["id"]
    make_task(client, p1, status="done")
    make_task(client, p1)
    make_task(client, p2)

    assert len(client.get(f"/api/tasks?project_id={p1}").get_json()["tasks"]) == 2
    assert len(client.get("/api/tasks?status=done").get_json()["tasks"]) == 1
    assert len(client.get(f"/api/tasks?project_id={p1}&status=todo").get_json()["tasks"]) == 1
    assert client.get("/api/tasks?status=bogus").status_code == 400
    assert client.get("/api/tasks?project_id=abc").status_code == 400


def test_user_data_isolation(app):
    alice = app.test_client()
    bob = app.test_client()
    register(alice, "alice")
    register(bob, "bob")

    pid = make_project(alice, name="Alice secret").get_json()["id"]
    tid = make_task(alice, pid).get_json()["id"]

    # Bob can't see, list, edit, or delete Alice's data.
    assert bob.get("/api/projects").get_json()["projects"] == []
    assert bob.get("/api/tasks").get_json()["tasks"] == []
    assert bob.get(f"/api/projects/{pid}").status_code == 404
    assert bob.put(f"/api/projects/{pid}", json={"name": "hacked"}).status_code == 404
    assert bob.delete(f"/api/projects/{pid}").status_code == 404
    assert bob.get(f"/api/tasks/{tid}").status_code == 404
    assert bob.put(f"/api/tasks/{tid}", json={"title": "hacked"}).status_code == 404
    assert bob.delete(f"/api/tasks/{tid}").status_code == 404
    assert bob.get(f"/api/tasks?project_id={pid}").get_json()["tasks"] == []

    # Bob can't add a task to Alice's project or move his task into it.
    assert make_task(bob, pid).status_code == 400
    bob_pid = make_project(bob).get_json()["id"]
    bob_tid = make_task(bob, bob_pid).get_json()["id"]
    assert bob.put(f"/api/tasks/{bob_tid}", json={"project_id": pid}).status_code == 400

    # Alice's data is unchanged.
    assert alice.get(f"/api/projects/{pid}").get_json()["name"] == "Alice secret"
    assert len(alice.get(f"/api/projects/{pid}").get_json()["tasks"]) == 1


def test_today_dashboard(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    make_project(client, name="Paused", status="on_hold")
    today = date.today()
    make_task(client, pid, title="late", due_date=(today - timedelta(days=2)).isoformat())
    make_task(client, pid, title="now", due_date=today.isoformat())
    make_task(client, pid, title="soon", due_date=(today + timedelta(days=3)).isoformat())
    make_task(client, pid, title="far", due_date=(today + timedelta(days=30)).isoformat())
    make_task(client, pid, title="done-late", status="done",
              due_date=(today - timedelta(days=1)).isoformat())

    data = client.get("/api/today").get_json()
    assert [t["title"] for t in data["overdue"]] == ["late"]
    assert [t["title"] for t in data["due_today"]] == ["now"]
    assert [t["title"] for t in data["upcoming"]] == ["soon"]
    assert [p["name"] for p in data["active_projects"]] == ["Test Project"]


def test_data_persists_after_restart(db_path):
    # First "run" of the server: create data.
    app1 = create_app({"TESTING": True, "SECRET_KEY": "x",
                       "SQLALCHEMY_DATABASE_URI": "sqlite:///" + db_path})
    c1 = app1.test_client()
    register(c1)
    pid = make_project(c1, name="Survives").get_json()["id"]
    make_task(c1, pid, title="Still here")

    # Brand-new app object on the same file = a restarted server.
    app2 = create_app({"TESTING": True, "SECRET_KEY": "x",
                       "SQLALCHEMY_DATABASE_URI": "sqlite:///" + db_path})
    c2 = app2.test_client()
    c2.post("/api/auth/login", json={"username": "alice", "password": "password123"})
    projects = c2.get("/api/projects").get_json()["projects"]
    assert projects[0]["name"] == "Survives"
    assert c2.get("/api/tasks").get_json()["tasks"][0]["title"] == "Still here"


def test_unknown_route_returns_json(client):
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.get_json() == {"error": "Not found."}


def test_task_list_order(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    make_task(client, pid, title="finished", status="done", due_date="2030-01-01")
    make_task(client, pid, title="no date")
    make_task(client, pid, title="later", due_date="2030-03-01")
    make_task(client, pid, title="sooner", due_date="2030-02-01")
    titles = [t["title"] for t in client.get("/api/tasks").get_json()["tasks"]]
    assert titles == ["sooner", "later", "no date", "finished"]
    project = client.get(f"/api/projects/{pid}").get_json()
    assert [t["title"] for t in project["tasks"]] == titles


def test_invalid_project_ids_return_400_not_500(client):
    """Bad IDs must never crash the server (500)."""
    register(client)
    pid = make_project(client).get_json()["id"]
    tid = make_task(client, pid).get_json()["id"]
    huge = 10**25  # too big for any database integer

    for bad in [{}, [pid], True, False, 1.5, -1, 0, "abc", "²", huge, None]:
        res = make_task(client, bad)
        assert res.status_code == 400, f"create with project_id={bad!r}"
        res = client.put(f"/api/tasks/{tid}", json={"project_id": bad})
        assert res.status_code == 400, f"move to project_id={bad!r}"

    # A string of digits is still accepted (HTML forms send strings).
    assert make_task(client, str(pid)).status_code == 201
    # The task was never moved by the rejected updates.
    assert client.get(f"/api/tasks/{tid}").get_json()["project_id"] == pid

    assert client.get(f"/api/tasks?project_id={huge}").status_code == 400
    assert client.get("/api/tasks?project_id=²").status_code == 400
    assert client.get(f"/api/projects/{huge}").status_code == 404
    assert client.put(f"/api/projects/{huge}", json={"name": "x"}).status_code == 404
    assert client.delete(f"/api/projects/{huge}").status_code == 404
    assert client.get(f"/api/tasks/{huge}").status_code == 404
    assert client.delete(f"/api/tasks/{huge}").status_code == 404


def test_today_dashboard_only_shows_own_data(app):
    alice = app.test_client()
    bob = app.test_client()
    register(alice, "alice")
    register(bob, "bob")
    today = date.today()

    # Bob has something in every dashboard section.
    bob_pid = make_project(bob, name="Bob project").get_json()["id"]
    for title, offset in [("bob-late", -2), ("bob-now", 0), ("bob-soon", 3)]:
        make_task(bob, bob_pid, title=title,
                  due_date=(today + timedelta(days=offset)).isoformat())

    # Alice has one task due today.
    alice_pid = make_project(alice, name="Alice project").get_json()["id"]
    make_task(alice, alice_pid, title="alice-now", due_date=today.isoformat())

    data = alice.get("/api/today").get_json()
    assert data["overdue"] == []
    assert [t["title"] for t in data["due_today"]] == ["alice-now"]
    assert data["upcoming"] == []
    assert [p["name"] for p in data["active_projects"]] == ["Alice project"]
    assert "bob" not in str(data).lower()

    # And the other way round.
    data = bob.get("/api/today").get_json()
    assert [t["title"] for t in data["due_today"]] == ["bob-now"]
    assert [p["name"] for p in data["active_projects"]] == ["Bob project"]
    assert "alice" not in str(data).lower()


def test_very_long_id_in_filter_returns_400(client):
    register(client)
    # Thousands of digits used to crash the server inside int().
    assert client.get("/api/tasks?project_id=" + "9" * 5000).status_code == 400


def test_ids_too_big_for_postgresql_are_rejected(client):
    # PostgreSQL IDs are 32-bit, so 2**31 can't exist (and must not reach
    # the database, where it would cause an "integer out of range" error).
    register(client)
    pid = make_project(client).get_json()["id"]
    too_big = 2**31
    assert client.get(f"/api/projects/{too_big}").status_code == 404
    assert client.get(f"/api/tasks/{too_big}").status_code == 404
    assert client.get(f"/api/tasks?project_id={too_big}").status_code == 400
    assert make_task(client, too_big).status_code == 400
    assert make_task(client, pid).status_code == 201


def test_database_url_setting(monkeypatch, tmp_path):
    from app import get_database_url

    # Without DATABASE_URL: the SQLite file in the instance folder.
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert get_database_url("/some/folder") == "sqlite:////some/folder/workflow.db"

    # With DATABASE_URL: that database is used instead.
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pw@localhost/workflow")
    assert get_database_url("/some/folder") == "postgresql://user:pw@localhost/workflow"

    # And create_app really connects to it (a temporary SQLite file here).
    db_file = tmp_path / "from_env.db"
    monkeypatch.setenv("DATABASE_URL", "sqlite:///" + str(db_file))
    create_app({"TESTING": True, "SECRET_KEY": "x"})
    assert db_file.exists()  # tables were created in that database


def test_test_database_safeguard(tmp_path):
    from conftest import check_test_database

    # A name without "test" is refused.
    assert "does not contain 'test'" in check_test_database(
        "sqlite:///" + str(tmp_path / "workflow.db"))

    # An empty test database is accepted.
    test_db = "sqlite:///" + str(tmp_path / "workflow_test.db")
    assert check_test_database(test_db) is None

    # A test database that already has WorkFlow tables is refused.
    create_app({"TESTING": True, "SECRET_KEY": "x", "SQLALCHEMY_DATABASE_URI": test_db})
    assert "already has WorkFlow tables" in check_test_database(test_db)
