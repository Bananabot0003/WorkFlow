from conftest import make_project, make_task, register


def test_tasks_pagination(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    for day in range(1, 24):  # 23 tasks, due on different days
        make_task(client, pid, title=f"Task {day}", due_date=f"2030-01-{day:02d}")

    # Default: page 1, 10 per page.
    data = client.get("/api/tasks").get_json()
    assert data["page"] == 1
    assert data["per_page"] == 10
    assert data["total"] == 23
    assert data["pages"] == 3
    assert len(data["tasks"]) == 10
    assert data["tasks"][0]["title"] == "Task 1"

    data = client.get("/api/tasks?page=3").get_json()
    assert [t["title"] for t in data["tasks"]] == ["Task 21", "Task 22", "Task 23"]

    data = client.get("/api/tasks?page=2&per_page=5").get_json()
    assert data["pages"] == 5
    assert [t["title"] for t in data["tasks"]] == [f"Task {n}" for n in range(6, 11)]


def test_pages_keep_a_consistent_order(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    # Same due date for every task, so only the id decides the order.
    for n in range(12):
        make_task(client, pid, title=f"Same day {n}", due_date="2030-05-01")

    seen = []
    for page in [1, 2, 3]:
        tasks = client.get(f"/api/tasks?page={page}&per_page=5").get_json()["tasks"]
        seen += [t["id"] for t in tasks]
    assert len(seen) == 12
    assert len(set(seen)) == 12  # no task repeated or skipped
    assert seen == sorted(seen)


def test_projects_pagination_and_order(client):
    register(client)
    for name in ["delta", "Alpha", "charlie", "Bravo", "echo", "Bravo"]:
        make_project(client, name=name)

    data = client.get("/api/projects?per_page=4").get_json()
    assert data["total"] == 6
    assert data["pages"] == 2
    # Sorted by name ignoring upper/lower case; duplicates sorted by id.
    names = [p["name"] for p in data["projects"]]
    names += [p["name"] for p in client.get("/api/projects?per_page=4&page=2").get_json()["projects"]]
    assert names == ["Alpha", "Bravo", "Bravo", "charlie", "delta", "echo"]


def test_pagination_keeps_filters(client):
    register(client)
    p1 = make_project(client, name="One").get_json()["id"]
    p2 = make_project(client, name="Two").get_json()["id"]
    for _ in range(12):
        make_task(client, p1)
    for _ in range(4):
        make_task(client, p1, status="done")
    for _ in range(3):
        make_task(client, p2)

    data = client.get(f"/api/tasks?project_id={p1}&status=todo&page=2").get_json()
    assert data["total"] == 12
    assert data["pages"] == 2
    assert len(data["tasks"]) == 2
    assert all(t["project_id"] == p1 and t["status"] == "todo" for t in data["tasks"])


def test_empty_pages(client):
    register(client)
    # No records at all.
    data = client.get("/api/tasks").get_json()
    assert data == {"tasks": [], "page": 1, "per_page": 10, "total": 0, "pages": 0}
    assert client.get("/api/projects").get_json()["projects"] == []

    # A page past the end is empty but still reports the totals.
    pid = make_project(client).get_json()["id"]
    make_task(client, pid)
    data = client.get("/api/tasks?page=5").get_json()
    assert data["tasks"] == []
    assert data["total"] == 1
    assert data["pages"] == 1


def test_invalid_pagination_values(client):
    register(client)
    bad_values = ["0", "-1", "abc", "1.5", "²", " 2", "9" * 50]
    for value in bad_values:
        assert client.get(f"/api/tasks?page={value}").status_code == 400, value
        assert client.get(f"/api/tasks?per_page={value}").status_code == 400, value
        assert client.get(f"/api/projects?page={value}").status_code == 400, value
        assert client.get(f"/api/projects?per_page={value}").status_code == 400, value

    # Page sizes above the maximum are refused.
    assert client.get("/api/tasks?per_page=51").status_code == 400
    assert client.get("/api/projects?per_page=1000").status_code == 400
    assert client.get("/api/tasks?per_page=50").status_code == 200

    res = client.get("/api/tasks?per_page=0")
    assert res.get_json() == {"error": "per_page must be a whole number from 1 to 50."}


def test_pagination_only_shows_own_records(app):
    alice = app.test_client()
    bob = app.test_client()
    register(alice, "alice")
    register(bob, "bob")

    alice_pid = make_project(alice, name="Alice project").get_json()["id"]
    for _ in range(15):
        make_task(alice, alice_pid, title="alice task")
    bob_pid = make_project(bob, name="Bob project").get_json()["id"]
    make_task(bob, bob_pid, title="bob task")

    data = bob.get("/api/tasks").get_json()
    assert data["total"] == 1
    assert data["pages"] == 1
    for page in [1, 2, 3]:
        tasks = bob.get(f"/api/tasks?page={page}").get_json()["tasks"]
        assert all(t["title"] == "bob task" for t in tasks)

    # Filtering by someone else's project finds nothing.
    data = bob.get(f"/api/tasks?project_id={alice_pid}").get_json()
    assert data["tasks"] == [] and data["total"] == 0

    data = bob.get("/api/projects").get_json()
    assert [p["name"] for p in data["projects"]] == ["Bob project"]
    assert data["total"] == 1

    # Not logged in: no pages at all.
    anonymous = app.test_client()
    assert anonymous.get("/api/tasks?page=1").status_code == 401
    assert anonymous.get("/api/projects?page=1").status_code == 401


def test_project_options_lists_all_own_projects(app):
    alice = app.test_client()
    bob = app.test_client()
    register(alice, "alice")
    register(bob, "bob")
    for n in range(12):  # more than one page of projects
        make_project(alice, name=f"Project {n:02d}")
    make_project(bob, name="Bob project")

    options = alice.get("/api/projects/options").get_json()
    assert len(options) == 12
    assert options[0] == {"id": options[0]["id"], "name": "Project 00"}
    assert "Bob project" not in [o["name"] for o in options]
    assert app.test_client().get("/api/projects/options").status_code == 401


def test_progress_unchanged_by_pagination(client):
    register(client)
    pid = make_project(client).get_json()["id"]
    for n in range(12):
        make_task(client, pid, status="done" if n < 3 else "todo")

    # Progress counts every task in the project, not just one page.
    project = client.get("/api/projects").get_json()["projects"][0]
    assert project["task_count"] == 12
    assert project["completed_count"] == 3
    assert project["progress"] == 25
