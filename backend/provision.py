"""One-shot migration job. Only the migration container receives owner credentials."""
import os
import re

from .database import Database


def provision():
    import psycopg
    from psycopg import sql

    db = Database.configured()
    password = os.environ["PK_APP_PASSWORD"]
    if not db.postgres or not re.fullmatch(r"[A-Za-z0-9]{32,128}", password):
        raise RuntimeError("Use PostgreSQL and a 32–128 character alphanumeric app secret")
    db.migrate()
    with psycopg.connect(db.location, connect_timeout=5) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(8712943)")
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname='pk_runtime'").fetchone():
            conn.execute("CREATE ROLE pk_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE")
        else:
            elevated = conn.execute(
                "SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls "
                "OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) "
                "FROM pg_roles WHERE rolname='pk_runtime'"
            ).fetchone()
            if elevated[0]:
                raise RuntimeError("Do not reuse a privileged role")
        conn.execute(sql.SQL("ALTER ROLE pk_runtime PASSWORD {}").format(sql.Literal(password)))
        conn.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
        conn.execute("GRANT USAGE ON SCHEMA public TO pk_runtime")
        conn.execute("GRANT SELECT ON migrations, destination_profiles, destination_sources, destination_observations TO pk_runtime")
        conn.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON accounts, sessions, cases, auth_limits, reports, report_links TO pk_runtime")


if __name__ == "__main__":
    provision()
