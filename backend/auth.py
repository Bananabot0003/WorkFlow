"""Registration, login, logout, and the login_required decorator."""
from functools import wraps

from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from models import User, db
from validation import EMAIL_PATTERN, USERNAME_PATTERN, get_json_body

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

MIN_PASSWORD_LENGTH = 8
# Hashing is deliberately slow, so very long passwords could be used to
# overload the server. 128 characters is plenty for any real password.
MAX_PASSWORD_LENGTH = 128


def login_required(view):
    """Reject the request with 401 unless a user is logged in."""

    @wraps(view)
    def wrapper(*args, **kwargs):
        if session.get("user_id") is None:
            return jsonify({"error": "You must be logged in."}), 401
        return view(*args, **kwargs)

    return wrapper


def current_user_id():
    return session.get("user_id")


@auth_bp.post("/register")
def register():
    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not USERNAME_PATTERN.match(username):
        return jsonify({
            "error": "Username must be 3-30 characters: letters, numbers, or underscores."
        }), 400
    # 120 matches the email column size in models.py.
    if not EMAIL_PATTERN.match(email) or len(email) > 120:
        return jsonify({"error": "Please enter a valid email address."}), 400
    if (
        not isinstance(password, str)
        or len(password) < MIN_PASSWORD_LENGTH
        or len(password) > MAX_PASSWORD_LENGTH
    ):
        return jsonify({
            "error": f"Password must be {MIN_PASSWORD_LENGTH}-{MAX_PASSWORD_LENGTH} characters."
        }), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"error": "That username is already taken."}), 409
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "That email is already registered."}), 409

    user = User(
        username=username,
        email=email,
        password_hash=generate_password_hash(password),
    )
    db.session.add(user)
    db.session.commit()

    session.clear()
    session["user_id"] = user.id
    return jsonify(user.to_dict()), 201


@auth_bp.post("/login")
def login():
    data = get_json_body(request)
    if data is None:
        return jsonify({"error": "Request body must be JSON."}), 400

    username = str(data.get("username", "")).strip()
    password = data.get("password", "")

    user = User.query.filter_by(username=username).first()
    # Use the same message for "no such user" and "wrong password" so
    # attackers can't tell which usernames exist.
    if (
        user is None
        or not isinstance(password, str)
        or len(password) > MAX_PASSWORD_LENGTH  # don't spend time hashing huge input
        or not check_password_hash(user.password_hash, password)
    ):
        return jsonify({"error": "Invalid username or password."}), 401

    session.clear()
    session["user_id"] = user.id
    return jsonify(user.to_dict())


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"message": "Logged out."})


@auth_bp.get("/me")
def me():
    user_id = current_user_id()
    user = db.session.get(User, user_id) if user_id else None
    if user is None:
        return jsonify({"error": "Not logged in."}), 401
    return jsonify(user.to_dict())
