from conftest import register
from models import User


def test_register_logs_user_in(client):
    res = register(client)
    assert res.status_code == 201
    assert res.get_json()["username"] == "alice"
    assert "password_hash" not in res.get_json()
    assert client.get("/api/auth/me").status_code == 200


def test_password_is_hashed(client, app):
    register(client, password="password123")
    with app.app_context():
        user = User.query.filter_by(username="alice").first()
        assert user.password_hash != "password123"
        assert "password123" not in user.password_hash
        assert user.password_hash.startswith(("scrypt:", "pbkdf2:"))


def test_login_and_logout(client):
    register(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401

    res = client.post("/api/auth/login", json={"username": "alice", "password": "password123"})
    assert res.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_login_wrong_password(client):
    register(client)
    client.post("/api/auth/logout")
    res = client.post("/api/auth/login", json={"username": "alice", "password": "wrongpass1"})
    assert res.status_code == 401
    res = client.post("/api/auth/login", json={"username": "nobody", "password": "password123"})
    assert res.status_code == 401


def test_register_invalid_input(client):
    assert register(client, username="a").status_code == 400            # too short
    assert register(client, username="bad name!").status_code == 400    # bad chars
    assert register(client, password="short").status_code == 400        # short password
    res = client.post("/api/auth/register", json={
        "username": "bob", "email": "not-an-email", "password": "password123"})
    assert res.status_code == 400
    res = client.post("/api/auth/register", json={
        "username": "bob", "email": "b" * 120 + "@example.com", "password": "password123"})
    assert res.status_code == 400                                       # email too long
    res = client.post("/api/auth/register", data="not json", content_type="text/plain")
    assert res.status_code == 400


def test_register_duplicate(client):
    register(client)
    client.post("/api/auth/logout")
    assert register(client).status_code == 409


def test_protected_routes_require_login(client):
    assert client.get("/api/projects").status_code == 401
    assert client.get("/api/tasks").status_code == 401
    assert client.get("/api/today").status_code == 401
    assert client.post("/api/projects", json={"name": "x"}).status_code == 401


def test_password_length_limits(client):
    assert register(client, password="x" * 129).status_code == 400   # too long
    assert register(client, password="x" * 128).status_code == 201   # longest allowed
    client.post("/api/auth/logout")
    res = client.post("/api/auth/login", json={"username": "alice", "password": "x" * 10000})
    assert res.status_code == 401


def test_secret_key_generated_and_kept_private(tmp_path, monkeypatch):
    import os
    import stat

    from app import load_secret_key

    monkeypatch.delenv("WORKFLOW_SECRET_KEY", raising=False)
    key1 = load_secret_key(str(tmp_path))
    key2 = load_secret_key(str(tmp_path))
    assert key1 == key2                      # same key every start-up
    assert len(key1) == 64                   # 32 random bytes as hex
    mode = stat.S_IMODE(os.stat(tmp_path / "secret_key").st_mode)
    assert mode == 0o600                     # only the owner can read it

    other_install = tmp_path / "other"
    other_install.mkdir()
    assert load_secret_key(str(other_install)) != key1  # each install gets its own key

    monkeypatch.setenv("WORKFLOW_SECRET_KEY", "from-environment")
    assert load_secret_key(str(tmp_path)) == "from-environment"
