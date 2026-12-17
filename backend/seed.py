"""Fill the database with FICTIONAL demo data.

Run with:  python seed.py
Creates the user  demo / demo1234  (removing any old demo user first).
Dates are relative to today so the Today page always has something to show.
"""
from datetime import date, timedelta

from werkzeug.security import generate_password_hash

from app import create_app
from models import Project, Task, User, db


def days(n):
    return date.today() + timedelta(days=n)


def seed():
    old = User.query.filter_by(username="demo").first()
    if old:
        db.session.delete(old)
        db.session.commit()

    user = User(
        username="demo",
        email="demo@example.com",
        password_hash=generate_password_hash("demo1234"),
    )

    garden = Project(name="Community Garden Website", priority="high", status="active",
                     description="Simple site for a made-up neighborhood garden club.",
                     due_date=days(14))
    study = Project(name="Final Exam Study Plan", priority="medium", status="active",
                    description="Review schedule for fictional course finals.",
                    due_date=days(10))
    move = Project(name="Apartment Move", priority="low", status="on_hold",
                   description="Packing and errands for a pretend move.")
    user.projects = [garden, study, move]

    garden.tasks = [
        Task(title="Sketch homepage layout", priority="medium", due_date=days(-3), status="done",
             completion_date=days(-3)),
        Task(title="Write volunteer sign-up copy", priority="high", due_date=days(-1)),
        Task(title="Pick color palette", priority="low", due_date=days(0), status="in_progress"),
        Task(title="Build event calendar page", priority="high", due_date=days(3)),
        Task(title="Collect photos from members", priority="low"),
    ]
    study.tasks = [
        Task(title="Review chapters 1-4", priority="high", due_date=days(0)),
        Task(title="Practice problem set", priority="medium", due_date=days(2)),
        Task(title="Make flash cards", priority="low", due_date=days(-5), status="done",
             completion_date=days(-4)),
        Task(title="Schedule study group session", priority="medium", due_date=days(5)),
        Task(title="Take practice exam", priority="high", due_date=days(8)),
    ]
    move.tasks = [
        Task(title="Order boxes", priority="medium", due_date=days(20)),
        Task(title="Return library books", priority="low", due_date=days(25)),
    ]

    db.session.add(user)
    db.session.commit()
    print("Seeded demo data. Log in as  demo / demo1234")


if __name__ == "__main__":
    with create_app().app_context():
        seed()
