"""Pagination for list endpoints, e.g.  GET /api/tasks?page=2&per_page=10"""
import math

from flask import request

DEFAULT_PER_PAGE = 10
MAX_PER_PAGE = 50


def read_positive_number(name, default):
    """Read a whole number of 1 or more from the query string.

    Returns `default` if the parameter is missing, or None if it is invalid.
    """
    text = request.args.get(name, "")
    if text == "":
        return default
    # The length limit stops absurdly large numbers like page=999...999.
    if not (text.isascii() and text.isdigit() and len(text) <= 9):
        return None
    number = int(text)
    return number if number >= 1 else None


def get_page_args():
    """Return (page, per_page, error) from the ?page= and ?per_page= parameters."""
    page = read_positive_number("page", 1)
    if page is None:
        return None, None, "page must be a whole number of 1 or more."

    per_page = read_positive_number("per_page", DEFAULT_PER_PAGE)
    if per_page is None or per_page > MAX_PER_PAGE:
        return None, None, f"per_page must be a whole number from 1 to {MAX_PER_PAGE}."

    return page, per_page, None


def paginate(query, page, per_page):
    """Run `query` for one page of results. Returns (items, total, pages).

    The query must already be filtered to the logged-in user's records
    and sorted, so every page comes out in the same order.
    """
    total = query.count()
    pages = math.ceil(total / per_page)
    if page > pages:
        return [], total, pages  # past the last page: nothing to show
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    return items, total, pages
