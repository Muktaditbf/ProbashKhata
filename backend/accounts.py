"""Explicit saves only. Browser cookies carry a random, revocable session token."""

import hashlib
import secrets
import time
from threading import BoundedSemaphore
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr, StrictBool

from .database import Database, production

router = APIRouter(prefix="/api")
LIFETIME = 12 * 3600
KDF_SLOTS = BoundedSemaphore(2)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Password(Input):
    password: SecretStr = Field(min_length=12, max_length=128)


class Credentials(Password):
    username: str = Field(pattern=r"^[A-Za-z0-9_][A-Za-z0-9_.-]{2,39}$")


class ChangePassword(Password):
    new_password: SecretStr = Field(min_length=12, max_length=128)


class Payment(Input):
    amount: float = Field(strict=True, gt=0, le=10**10, allow_inf_nan=False)
    receipt: StrictBool
    include: StrictBool = True
    title: str = Field(min_length=1, max_length=250)


NumberText = Annotated[str, Field(max_length=32, pattern=r"^[0-9]{0,10}(?:\.[0-9]{0,4})?$")]


class Money(Input):
    cost: NumberText = ""
    living: NumberText = ""
    family: NumberText = ""
    months: NumberText = ""
    rate: NumberText = ""
    extra: NumberText = "0"


class Slip(Input):
    base: NumberText = ""
    cut: NumberText = ""
    additional: NumberText = ""


class CaseData(Input):
    slip: Slip = Field(default_factory=Slip)
    month: Literal["", "part", "full"] = ""
    omitted: list[Literal["offer", "contract", "check", "slip"]] = Field(default_factory=list, max_length=4)
    title: str = Field(min_length=1, max_length=100, pattern=r"\S")
    offer: str = Field(default="", max_length=16000)
    contract: str = Field(default="", max_length=16000)
    payments: list[Payment] = Field(default_factory=list, max_length=200)
    draft: str = Field(default="", max_length=50000)
    currency: Literal["USD", "SAR", "QAR", "MYR", "SGD", "AED"] = "USD"
    income: NumberText = ""
    money: Money = Field(default_factory=Money)
    payslip: str = Field(default="", max_length=16000)
    borrowed: NumberText = ""
    loan: str = Field(default="", max_length=24000)


def database(request: Request) -> Database:
    return request.app.state.db


DB = Annotated[Database, Depends(database)]


def cookie():
    return "__Host-pk" if production() else "pk_local"


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def encode(secret, salt=None):
    salt = salt or secrets.token_hex(16)
    if not KDF_SLOTS.acquire(blocking=False):
        raise HTTPException(429, "busy")
    try:
        key = hashlib.scrypt(secret.get_secret_value().encode(), salt=bytes.fromhex(salt),
                             n=32768, r=8, p=3, maxmem=64 * 1024**2)
        return f"scrypt1:{salt}:{key.hex()}"
    finally:
        KDF_SLOTS.release()


def verify(password, stored):
    calculated = encode(password, stored.split(":")[1] if stored else None)
    if not stored or not secrets.compare_digest(calculated, stored):
        raise HTTPException(401, "invalid_credentials")


def throttle(db, request, group="auth", limit=20):
    now = int(time.time())
    bucket = digest(group + ":" + (request.client.host if request.client else "local"))
    with db.transaction(write=True) as sql:
        sql("DELETE FROM auth_limits WHERE expires<=?", (now,))
        count = sql(
            "INSERT INTO auth_limits(bucket,attempts,expires) VALUES (?,1,?) "
            "ON CONFLICT(bucket) DO UPDATE SET attempts=auth_limits.attempts+1 "
            "RETURNING attempts", (bucket, now + 300),
        ).fetchone()[0]
    if count > limit:
        raise HTTPException(429, "try_later")


def issue(sql, owner, response):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    sql("DELETE FROM sessions WHERE expires<=?", (now,))
    sql("INSERT INTO sessions(digest,owner,expires) VALUES (?,?,?)",
        (digest(token), owner, now + LIFETIME))
    response.set_cookie(cookie(), token, secure=production(), httponly=True,
                        max_age=LIFETIME, samesite="strict", path="/")


def current(request: Request, db: DB):
    token = request.cookies.get(cookie(), "")
    with db.transaction() as sql:
        row = sql("SELECT accounts.id,username FROM accounts JOIN sessions "
                  "ON sessions.owner=accounts.id WHERE digest=? AND expires>?",
                  (digest(token), int(time.time()))).fetchone()
    if not row:
        raise HTTPException(401, "sign_in_required")
    return row


User = Annotated[tuple[str, str], Depends(current)]


@router.post("/auth/register", status_code=201)
def register(data: Credentials, request: Request, response: Response, db: DB):
    throttle(db, request)
    username = data.username.lower()
    owner = secrets.token_hex(16)
    password = encode(data.password)
    with db.transaction(write=True) as sql:
        result = sql("INSERT INTO accounts(id,username,password_hash,created_at) "
                     "VALUES (?,?,?,?) ON CONFLICT(username) DO NOTHING",
                     (owner, username, password, int(time.time())))
        if not result.rowcount:
            raise HTTPException(409, "name_unavailable")
        issue(sql, owner, response)
    return {"username": username}


@router.post("/auth/login")
def login(data: Credentials, request: Request, response: Response, db: DB):
    throttle(db, request)
    username = data.username.lower()
    with db.transaction() as sql:
        row = sql("SELECT id,password_hash FROM accounts WHERE username=?", (username,)).fetchone()
    verify(data.password, row[1] if row else None)
    with db.transaction(write=True) as sql:
        # A concurrent password reset must invalidate a pending login.
        lock = " FOR UPDATE" if db.postgres else ""
        if not sql("SELECT id FROM accounts WHERE id=? AND password_hash=?" + lock, row).fetchone():
            raise HTTPException(401, "invalid_credentials")
        issue(sql, row[0], response)
    return {"username": username}


@router.get("/auth/me")
def me(user: User):
    return {"username": user[1]}


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: DB):
    with db.transaction(write=True) as sql:
        sql("DELETE FROM sessions WHERE digest=?", (digest(request.cookies.get(cookie(), "")),))
    response.delete_cookie(cookie(), secure=production(), httponly=True, samesite="strict")
    return {"ok": True}


@router.post("/auth/password")
@router.delete("/auth/account")
def manage_account(data: ChangePassword | Password, user: User, request: Request,
                   response: Response, db: DB):
    throttle(db, request)
    changing = request.method == "POST"
    if changing != isinstance(data, ChangePassword):
        raise HTTPException(422, "check_password_fields")
    with db.transaction() as sql:
        row = sql("SELECT password_hash FROM accounts WHERE id=?", (user[0],)).fetchone()
    verify(data.password, row[0] if row else None)
    replacement = encode(data.new_password) if changing else None
    with db.transaction(write=True) as sql:
        if changing:
            result = sql("UPDATE accounts SET password_hash=? WHERE id=? AND password_hash=?",
                         (replacement, user[0], row[0]))
        else:
            result = sql("DELETE FROM accounts WHERE id=? AND password_hash=?", (user[0], row[0]))
        if not result.rowcount:
            raise HTTPException(409, "account_changed")
        sql("DELETE FROM sessions WHERE owner=?", (user[0],))
    response.delete_cookie(cookie(), secure=production(), httponly=True, samesite="strict")
    return {"ok": True}


@router.get("/cases")
def list_cases(user: User, db: DB):
    with db.transaction() as sql:
        rows = sql("SELECT id,title,revision,updated_at FROM cases WHERE owner=? "
                   "ORDER BY updated_at DESC,id", (user[0],)).fetchall()
    return [dict(id=i, title=t, revision=v, updated_at=ts) for i, t, v, ts in rows]


@router.post("/cases", status_code=201)
def create_case(data: CaseData, user: User, db: DB, request: Request):
    if request.headers.get("x-pk-user") != user[1]:
        raise HTTPException(409, "account_changed")
    key = secrets.token_hex(16)
    with db.transaction(write=True) as sql:
        if db.postgres:
            sql("SELECT id FROM accounts WHERE id=? FOR UPDATE", (user[0],))
        if sql("SELECT COUNT(*) FROM cases WHERE owner=?", (user[0],)).fetchone()[0] >= 100:
            raise HTTPException(409, "case_limit")
        sql("INSERT INTO cases(id,owner,title,payload,revision,updated_at) VALUES (?,?,?,?,1,?)",
            (key, user[0], data.title, data.model_dump_json(), int(time.time())))
    return {"id": key, "revision": 1}


@router.get("/cases/{key}")
def load_case(key: str, user: User, db: DB):
    with db.transaction() as sql:
        row = sql("SELECT revision,payload FROM cases WHERE owner=? AND id=?",
                  (user[0], key)).fetchone()
    if not row:
        raise HTTPException(404, "not_found")
    return {"id": key, "revision": row[0], "data": CaseData.model_validate_json(row[1])}


@router.put("/cases/{key}")
@router.delete("/cases/{key}")
def modify_case(key: str, revision: int, request: Request, user: User, db: DB,
                data: CaseData | None = None):
    with db.transaction(write=True) as sql:
        args = (user[0], key, revision)
        if request.method == "DELETE":
            result = sql("DELETE FROM cases WHERE owner=? AND id=? AND revision=?", args)
        elif data:
            result = sql("UPDATE cases SET title=?,payload=?,revision=revision+1,updated_at=? "
                         "WHERE owner=? AND id=? AND revision=?",
                         (data.title, data.model_dump_json(), int(time.time()), *args))
        else:
            raise HTTPException(422, "missing_case")
        if not result.rowcount:
            if sql("SELECT id FROM cases WHERE owner=? AND id=?", args[:2]).fetchone():
                raise HTTPException(409, "stale_revision")
            raise HTTPException(404, "not_found")
    return {"id": key, "revision": revision + 1} if request.method == "PUT" else {"ok": True}
