"""Small helper functions for checking user input.

Each helper returns (value, error). If error is not None, the route
sends it back to the client with a 400 status.
"""
import re
from datetime import date

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_]{3,30}$")


def get_json_body(request):
    """Return the request's JSON body as a dict, or None if it is missing/invalid."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def clean_text(value, field, required=False, max_length=None):
    if value is None:
        value = ""
    if not isinstance(value, str):
        return None, f"{field} must be text."
    value = value.strip()
    if required and not value:
        return None, f"{field} is required."
    if max_length and len(value) > max_length:
        return None, f"{field} must be {max_length} characters or fewer."
    return value, None


def clean_choice(value, field, choices):
    if value not in choices:
        return None, f"{field} must be one of: {', '.join(choices)}."
    return value, None


# The largest ID a database row can have. PostgreSQL stores these IDs as
# 32-bit integers, and asking it about a bigger number causes an error.
MAX_ID = 2**31 - 1


def is_valid_id(value):
    """True if value is a whole number that could be a database ID."""
    return isinstance(value, int) and not isinstance(value, bool) and 0 < value <= MAX_ID


def parse_id(value):
    """Turn a project/task ID from JSON or a URL query into an int.

    Accepts 3 or "3". Returns None for anything else: booleans (True would
    otherwise count as 1), decimals, lists, objects, non-ASCII digits like
    "²", and numbers too large for the database.
    """
    # MAX_ID has 10 digits. Longer strings are rejected before int(), so
    # huge inputs can't crash the server.
    if isinstance(value, str) and value.isascii() and value.isdigit() and len(value) <= 10:
        value = int(value)
    return value if is_valid_id(value) else None


def clean_date(value, field):
    """Accept 'YYYY-MM-DD', an empty string, or None (no date)."""
    if value in (None, ""):
        return None, None
    if not isinstance(value, str):
        return None, f"{field} must be a date in YYYY-MM-DD format."
    try:
        return date.fromisoformat(value), None
    except ValueError:
        return None, f"{field} must be a date in YYYY-MM-DD format."
