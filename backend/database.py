"""One transaction per operation. SQL in migrations is shared by both engines."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .destinations import ensure_snapshot

MIGRATIONS = Path(__file__).with_name("migrations")


def production():
    return os.environ.get("PK_ENV", "local") == "production"


class Database:
    def __init__(self, location):
        self.location = location
        self.postgres = location.startswith(("postgresql://", "postgres://"))
        self.pool = None

    def open(self):
        """Reuse connections while serving. One-off jobs connect directly."""
        if self.postgres:
            from psycopg_pool import ConnectionPool

            self.pool = ConnectionPool(
                self.location, min_size=1, max_size=int(os.environ.get("PK_DB_POOL", "8")),
                timeout=5, max_idle=300, check=ConnectionPool.check_connection, open=True,
                kwargs={"connect_timeout": 5},
            )

    def close(self):
        if self.pool:
            self.pool.close()
            self.pool = None

    @classmethod
    def configured(cls):
        env = os.environ.get("PK_ENV", "local")
        if env not in ("local", "production"):
            raise RuntimeError("PK_ENV must be local or production")
        url = os.environ.get("PK_DATABASE_URL", "")
        if url and not url.startswith(("postgresql://", "postgres://")):
            raise RuntimeError("PK_DATABASE_URL must be a PostgreSQL URL")
        if production() and not url:
            raise RuntimeError("Production requires PK_DATABASE_URL")
        if not url:
            path = Path(os.environ.get("PK_SQLITE", Path.home() / ".probashkhata" / "data.sqlite3"))
            path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            path.touch(mode=0o600, exist_ok=True)
            url = str(path)
        return cls(url)

    @contextmanager
    def transaction(self, *, write=False):
        if self.postgres:
            import psycopg

            source = (
                self.pool.connection() if self.pool
                else psycopg.connect(self.location, connect_timeout=5)
            )
            with source as db:
                # A stuck query must not hold a shared connection.
                db.execute("SET LOCAL statement_timeout = '10s'")
                yield lambda sql, args=(): db.execute(sql.replace("?", "%s"), args)
            return
        db = sqlite3.connect(self.location, timeout=5)
        try:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA secure_delete=ON")
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                yield db.execute
        finally:
            db.close()

    def verify_runtime(self):
        with self.transaction() as execute:
            if self.postgres:
                privileged = execute(
                    "SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication "
                    "OR rolbypassrls OR has_schema_privilege(current_user,'public','CREATE') "
                    "FROM pg_roles WHERE rolname=current_user"
                ).fetchone()
                if not privileged or privileged[0]:
                    raise RuntimeError("Use a non-privileged runtime database role")
            installed = {row[0] for row in execute("SELECT name FROM migrations")}
            if installed != {p.name for p in MIGRATIONS.glob("*.sql")}:
                raise RuntimeError("Database and application versions differ")
            for table in ("accounts", "sessions", "cases", "auth_limits", "reports", "report_links"):
                execute("SELECT 1 FROM " + table + " LIMIT 1")
            ensure_snapshot(execute)

    def migrate(self):
        with self.transaction(write=True) as execute:
            if self.postgres:
                execute("SELECT pg_advisory_xact_lock(8712943)")
            execute("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)")
            installed = {row[0] for row in execute("SELECT name FROM migrations")}
            for path in sorted(MIGRATIONS.glob("*.sql")):
                if path.name not in installed:
                    for statement in path.read_text(encoding="utf8").split(";"):
                        if statement.strip():
                            execute(statement)
                    execute("INSERT INTO migrations(name) VALUES (?)", (path.name,))
            ensure_snapshot(execute, install=True)


if __name__ == "__main__":
    Database.configured().migrate()
