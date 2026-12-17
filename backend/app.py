"""WorkFlow Flask application.

Run with:  python app.py   (serves the API on http://127.0.0.1:5001)

Port 5001 is used because macOS uses port 5000 for AirPlay Receiver.
The server listens on 127.0.0.1 only, so other computers can't reach it.
"""
import os
import secrets

from flask import Flask, jsonify

from auth import auth_bp
from dashboard import dashboard_bp
from models import db
from projects import projects_bp
from tasks import tasks_bp


def load_secret_key(instance_path):
    """Return the key Flask uses to sign session cookies.

    1. If the WORKFLOW_SECRET_KEY environment variable is set, use it.
    2. Otherwise use backend/instance/secret_key, creating it with a random
       value the first time. The instance/ folder is in .gitignore, so the
       key never ends up on GitHub, and every computer gets its own key.
    """
    key = os.environ.get("WORKFLOW_SECRET_KEY")
    if key:
        return key

    key_path = os.path.join(instance_path, "secret_key")
    if not os.path.exists(key_path):
        # Create the file readable only by the current user (permissions 600).
        fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_hex(32))
    with open(key_path) as f:
        return f.read().strip()


def get_database_url(instance_path):
    """Return the database the app should use.

    If the DATABASE_URL environment variable is set (for example to a
    PostgreSQL database), use it. Otherwise use the SQLite file
    backend/instance/workflow.db, so no setup is needed.
    """
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        return database_url
    return "sqlite:///" + os.path.join(instance_path, "workflow.db")


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)

    os.makedirs(app.instance_path, exist_ok=True)
    app.config["SQLALCHEMY_DATABASE_URI"] = get_database_url(app.instance_path)
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    if test_config:
        app.config.update(test_config)  # tests supply their own SECRET_KEY

    if not app.config.get("SECRET_KEY"):
        app.config["SECRET_KEY"] = load_secret_key(app.instance_path)

    db.init_app(app)
    with app.app_context():
        db.create_all()

    app.register_blueprint(auth_bp)
    app.register_blueprint(projects_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(dashboard_bp)

    # Return JSON (not HTML) for errors so the React app can show them.
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": "Not found."}), 404

    @app.errorhandler(405)
    def method_not_allowed(error):
        return jsonify({"error": "Method not allowed."}), 405

    @app.errorhandler(500)
    def server_error(error):
        return jsonify({"error": "Something went wrong on the server."}), 500

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5001, debug=True)
