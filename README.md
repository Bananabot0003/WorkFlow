# WorkFlow

WorkFlow is a project and task management application for keeping track of projects, tasks and deadlines in one place. Each user has a private account and sees only their own projects and tasks.

## Features

- Register, log in and log out
- Create, view, edit and delete projects
- Create, view, edit and delete tasks, and move tasks between projects
- Set priorities, statuses and due dates
- Mark tasks complete or reopen them
- Track project progress (completed tasks out of total tasks)
- Today dashboard with overdue, due today and upcoming tasks, plus active projects
- Filter tasks by project and status
- Paginated project and task lists

## Technologies

- Frontend: React, JavaScript, Vite, React Router, CSS
- Backend: Python, Flask, Flask-SQLAlchemy, Werkzeug password hashing, session-based login
- Database: SQLite (default) or PostgreSQL
- Testing: pytest, Playwright (browser tests), oxlint

## Backend Setup

    cd backend
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    python seed.py      # optional: fictional demo data, log in as demo / demo1234
    python app.py

The API runs at http://127.0.0.1:5001 (port 5000 is often used by macOS AirPlay).

## Frontend Setup

In another terminal:

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173 in your browser. Vite forwards `/api` requests to the Flask server.

## Database Configuration

By default WorkFlow uses a SQLite file at `backend/instance/workflow.db`. It is created automatically and needs no setup.

To use PostgreSQL instead, with PostgreSQL running, create a database and set the `DATABASE_URL` environment variable before starting the backend:

    createdb workflow
    export DATABASE_URL=postgresql://localhost/workflow
    python app.py

If your database needs a username and password, use the form `postgresql://USER:PASSWORD@HOST:5432/DATABASE`. Keep this value in your environment, not in the code. The tables are created automatically on startup.

The key used to sign login sessions is generated on first run and stored in `backend/instance/secret_key`. To set it yourself, use the `WORKFLOW_SECRET_KEY` environment variable.

## API Endpoints

All endpoints outside `/api/auth` require a logged-in user. Users can only see and change their own projects and tasks.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account and log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Get the logged-in user |
| GET | `/api/projects` | List projects (paginated) |
| POST | `/api/projects` | Create a project |
| GET | `/api/projects/options` | List every project's id and name (for menus) |
| GET | `/api/projects/<id>` | Get a project and its tasks |
| PUT | `/api/projects/<id>` | Update a project |
| DELETE | `/api/projects/<id>` | Delete a project and its tasks |
| GET | `/api/tasks` | List tasks (paginated, optional `project_id` and `status` filters) |
| POST | `/api/tasks` | Create a task |
| GET | `/api/tasks/<id>` | Get a task |
| PUT | `/api/tasks/<id>` | Update a task |
| DELETE | `/api/tasks/<id>` | Delete a task |
| GET | `/api/today` | Dashboard data: overdue, due today, next 7 days, active projects |

Request and response bodies are JSON. Errors are returned as `{"error": "message"}`.

## Pagination

`GET /api/projects` and `GET /api/tasks` return one page of results:

    GET /api/tasks?page=2&per_page=10
    GET /api/tasks?project_id=3&status=todo&page=1

- `page` starts at 1 (default 1)
- `per_page` can be 1 to 50 (default 10)
- Invalid values return a `400` error
- A page past the end returns an empty list

Example response:

    {
      "tasks": [ ... ],
      "page": 2,
      "per_page": 10,
      "total": 23,
      "pages": 3
    }

Projects are sorted by name. Tasks are sorted with unfinished tasks first, then by due date.

## Tests

Backend tests (use a temporary database):

    cd backend
    source venv/bin/activate
    python -m pytest

To run the backend tests against PostgreSQL, create a new, empty database whose name contains `test` and set `TEST_DATABASE_URL`:

    createdb workflow_test
    TEST_DATABASE_URL=postgresql://localhost/workflow_test python -m pytest

The tests delete their tables after each test, so they refuse to start if the database name does not contain `test` or the database already has WorkFlow tables.

Frontend lint and production build:

    cd frontend
    npm run lint
    npm run build

Browser tests use Google Chrome and need both servers running with demo data. They create a test account each run, so use a separate database:

    cd backend
    export DATABASE_URL=sqlite:////tmp/workflow-browser-test.db
    python seed.py
    python app.py

Then, with the frontend running (`npm run dev`), in another terminal:

    cd frontend
    npm run test:e2e
