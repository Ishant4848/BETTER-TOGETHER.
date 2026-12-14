#!/usr/bin/env python3
"""
BETTER TOGETHER. — Local SQLite Database & Static HTTP Server
Zero external dependencies (Python 3 standard library: sqlite3 + http.server).
"""

import json
import math
import os
import re
import sqlite3
import sys
import threading
import time
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("BT_DB_PATH", os.path.join(BASE_DIR, "better_together.db"))
DEFAULT_PORT = int(os.environ.get("PORT", "8091"))

STARTING_CREDITS = 10
MAX_ACTIVE_BOOKINGS = 3
TWO_HOURS_MS = 2 * 60 * 60 * 1000
MINUTE_MS = 60 * 1000
HOUR_MS = 60 * MINUTE_MS
DAY_MS = 24 * HOUR_MS

CATEGORIES = [
    "Programming",
    "Design",
    "Math & Science",
    "Languages",
    "Career & Productivity",
    "Music & Media",
]
DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"]
DURATIONS = [30, 60]

DB_LOCK = threading.Lock()


def now_ms() -> int:
    return int(time.time() * 1000)


def get_conn(db_path: str = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, timeout=15.0, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS members (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            major TEXT NOT NULL,
            starting_credits INTEGER NOT NULL DEFAULT 10
        );

        CREATE TABLE IF NOT EXISTS offers (
            id TEXT PRIMARY KEY,
            mentor_id TEXT NOT NULL REFERENCES members(id),
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            difficulty TEXT NOT NULL CHECK(difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
            duration INTEGER NOT NULL CHECK(duration IN (30, 60)),
            credit_cost INTEGER NOT NULL CHECK(credit_cost BETWEEN 1 AND 5),
            created_at_ms INTEGER NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS offer_slots (
            id TEXT PRIMARY KEY,
            offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
            start_time_ms INTEGER NOT NULL,
            booked_by_booking_id TEXT
        );

        CREATE TABLE IF NOT EXISTS bookings (
            id TEXT PRIMARY KEY,
            offer_id TEXT NOT NULL REFERENCES offers(id),
            slot_id TEXT NOT NULL REFERENCES offer_slots(id),
            skill_title TEXT NOT NULL,
            learner_id TEXT NOT NULL REFERENCES members(id),
            mentor_id TEXT NOT NULL REFERENCES members(id),
            start_time_ms INTEGER NOT NULL,
            duration INTEGER NOT NULL,
            credit_cost INTEGER NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('Booked', 'Completed', 'Cancelled')),
            rating INTEGER CHECK(rating IS NULL OR (rating BETWEEN 1 AND 5)),
            created_at_ms INTEGER NOT NULL,
            cancelled_at_ms INTEGER,
            completed_at_ms INTEGER
        );

        CREATE TABLE IF NOT EXISTS ledger (
            id TEXT PRIMARY KEY,
            member_id TEXT NOT NULL REFERENCES members(id),
            type TEXT NOT NULL CHECK(type IN ('Booking', 'Refund', 'Teaching Earned')),
            amount INTEGER NOT NULL,
            booking_id TEXT NOT NULL REFERENCES bookings(id),
            description TEXT NOT NULL,
            created_at_ms INTEGER NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_unique_reward_refund
            ON ledger(booking_id, type)
            WHERE type IN ('Refund', 'Teaching Earned');
        """
    )


def build_seed_payload(base_now_ms: int | None = None) -> dict:
    base = base_now_ms if base_now_ms is not None else now_ms()
    rounded_now = int(math.ceil(base / (5 * MINUTE_MS)) * (5 * MINUTE_MS))

    members = [
        {"id": "mem_1", "name": "Maya Lin", "major": "Computer Science", "startingCredits": STARTING_CREDITS},
        {"id": "mem_2", "name": "Liam O'Connor", "major": "Product Design", "startingCredits": STARTING_CREDITS},
        {"id": "mem_3", "name": "Priya Nair", "major": "Applied Mathematics", "startingCredits": STARTING_CREDITS},
        {"id": "mem_4", "name": "Mateo Silva", "major": "Economics & Media", "startingCredits": STARTING_CREDITS},
        {"id": "mem_5", "name": "Hana Sato", "major": "Linguistics & Data", "startingCredits": STARTING_CREDITS},
    ]

    def fslot(slot_id: str, offset_ms: int) -> dict:
        return {"id": slot_id, "startTimeMs": rounded_now + offset_ms, "bookedByBookingId": None}

    def pslot(slot_id: str, offset_ms: int, booking_id: str) -> dict:
        return {"id": slot_id, "startTimeMs": rounded_now + offset_ms, "bookedByBookingId": booking_id}

    offers = [
        {
            "id": "off_1",
            "mentorId": "mem_1",
            "title": "Python Debugging & Problem Solving",
            "category": "Programming",
            "difficulty": "Beginner",
            "duration": 60,
            "creditCost": 3,
            "createdAtMs": rounded_now - 5 * DAY_MS,
            "slots": [
                pslot("slot_901", -2 * DAY_MS, "BK-1004"),
                fslot("slot_101", 50 * MINUTE_MS),
                fslot("slot_102", 1 * DAY_MS + 2 * HOUR_MS),
                fslot("slot_103", 3 * DAY_MS + 4 * HOUR_MS),
            ],
        },
        {
            "id": "off_2",
            "mentorId": "mem_1",
            "title": "SQL Queries & Relational Schemas",
            "category": "Programming",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 4,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "slots": [
                fslot("slot_104", 4 * HOUR_MS),
                fslot("slot_105", 2 * DAY_MS + 1 * HOUR_MS),
                fslot("slot_106", 5 * DAY_MS),
            ],
        },
        {
            "id": "off_3",
            "mentorId": "mem_1",
            "title": "Git Branching & Merge Workflows",
            "category": "Programming",
            "difficulty": "Beginner",
            "duration": 30,
            "creditCost": 2,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "slots": [
                fslot("slot_107", 70 * MINUTE_MS),
                fslot("slot_108", 1 * DAY_MS + 5 * HOUR_MS),
                fslot("slot_109", 4 * DAY_MS + 2 * HOUR_MS),
            ],
        },
        {
            "id": "off_4",
            "mentorId": "mem_2",
            "title": "Figma Wireframing Basics",
            "category": "Design",
            "difficulty": "Beginner",
            "duration": 60,
            "creditCost": 2,
            "createdAtMs": rounded_now - 5 * DAY_MS,
            "slots": [
                fslot("slot_110", 55 * MINUTE_MS),
                fslot("slot_111", 1 * DAY_MS + 2 * HOUR_MS),
                fslot("slot_112", 3 * DAY_MS + 1 * HOUR_MS),
            ],
        },
        {
            "id": "off_5",
            "mentorId": "mem_2",
            "title": "Responsive CSS Grid & Flexbox",
            "category": "Design",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 3,
            "createdAtMs": rounded_now - 5 * DAY_MS,
            "slots": [
                pslot("slot_902", -3 * DAY_MS, "BK-1001"),
                fslot("slot_113", 6 * HOUR_MS),
                fslot("slot_114", 2 * DAY_MS + 3 * HOUR_MS),
                fslot("slot_115", 6 * DAY_MS),
            ],
        },
        {
            "id": "off_6",
            "mentorId": "mem_2",
            "title": "UI Typography & Hierarchy Audit",
            "category": "Design",
            "difficulty": "Advanced",
            "duration": 30,
            "creditCost": 4,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "slots": [
                fslot("slot_116", 8 * HOUR_MS),
                fslot("slot_117", 2 * DAY_MS + 5 * HOUR_MS),
                fslot("slot_118", 4 * DAY_MS + 6 * HOUR_MS),
            ],
        },
        {
            "id": "off_7",
            "mentorId": "mem_3",
            "title": "Linear Algebra Matrix Intuition",
            "category": "Math & Science",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 3,
            "createdAtMs": rounded_now - 5 * DAY_MS,
            "slots": [
                pslot("slot_903", -2 * DAY_MS - 3 * HOUR_MS, "BK-1002"),
                fslot("slot_119", 55 * MINUTE_MS),
                fslot("slot_120", 1 * DAY_MS + 6 * HOUR_MS),
                fslot("slot_121", 4 * DAY_MS),
            ],
        },
        {
            "id": "off_8",
            "mentorId": "mem_3",
            "title": "Probability & Bayes Theorem Prep",
            "category": "Math & Science",
            "difficulty": "Beginner",
            "duration": 30,
            "creditCost": 2,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "slots": [
                fslot("slot_122", 75 * MINUTE_MS),
                fslot("slot_123", 1 * DAY_MS + 2 * HOUR_MS),
                fslot("slot_124", 5 * DAY_MS + 3 * HOUR_MS),
            ],
        },
        {
            "id": "off_9",
            "mentorId": "mem_3",
            "title": "Calculus Optimization Walkthrough",
            "category": "Math & Science",
            "difficulty": "Advanced",
            "duration": 60,
            "creditCost": 5,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "slots": [
                fslot("slot_125", 10 * HOUR_MS),
                fslot("slot_126", 3 * DAY_MS + 2 * HOUR_MS),
                fslot("slot_127", 6 * DAY_MS + 1 * HOUR_MS),
            ],
        },
        {
            "id": "off_10",
            "mentorId": "mem_4",
            "title": "Technical Resume & Portfolio Review",
            "category": "Career & Productivity",
            "difficulty": "Beginner",
            "duration": 30,
            "creditCost": 1,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "slots": [
                fslot("slot_128", 45 * MINUTE_MS),
                fslot("slot_129", 1 * DAY_MS + 3 * HOUR_MS),
                fslot("slot_130", 3 * DAY_MS + 5 * HOUR_MS),
            ],
        },
        {
            "id": "off_11",
            "mentorId": "mem_4",
            "title": "Mock Behavioral Interview Practice",
            "category": "Career & Productivity",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 3,
            "createdAtMs": rounded_now - 5 * DAY_MS,
            "slots": [
                pslot("slot_904", -1 * DAY_MS - 4 * HOUR_MS, "BK-1003"),
                fslot("slot_131", 5 * HOUR_MS),
                fslot("slot_132", 2 * DAY_MS + 4 * HOUR_MS),
                fslot("slot_133", 5 * DAY_MS + 2 * HOUR_MS),
            ],
        },
        {
            "id": "off_12",
            "mentorId": "mem_4",
            "title": "Podcast Audio Cleanup & Editing",
            "category": "Music & Media",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 4,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "slots": [
                fslot("slot_134", 7 * HOUR_MS),
                fslot("slot_135", 2 * DAY_MS + 6 * HOUR_MS),
                fslot("slot_136", 4 * DAY_MS + 5 * HOUR_MS),
            ],
        },
        {
            "id": "off_13",
            "mentorId": "mem_5",
            "title": "Conversational Japanese Basics",
            "category": "Languages",
            "difficulty": "Beginner",
            "duration": 30,
            "creditCost": 2,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "slots": [
                fslot("slot_137", 60 * MINUTE_MS),
                fslot("slot_138", 1 * DAY_MS + 7 * HOUR_MS),
                fslot("slot_139", 4 * DAY_MS + 3 * HOUR_MS),
            ],
        },
        {
            "id": "off_14",
            "mentorId": "mem_5",
            "title": "Academic Essay Structure & Clarity",
            "category": "Languages",
            "difficulty": "Intermediate",
            "duration": 60,
            "creditCost": 3,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "slots": [
                fslot("slot_140", 9 * HOUR_MS),
                fslot("slot_141", 3 * DAY_MS + 3 * HOUR_MS),
                fslot("slot_142", 5 * DAY_MS + 4 * HOUR_MS),
            ],
        },
        {
            "id": "off_15",
            "mentorId": "mem_5",
            "title": "Data Storytelling with Charts",
            "category": "Career & Productivity",
            "difficulty": "Advanced",
            "duration": 30,
            "creditCost": 5,
            "createdAtMs": rounded_now - 2 * DAY_MS,
            "slots": [
                fslot("slot_143", 12 * HOUR_MS),
                fslot("slot_144", 3 * DAY_MS + 6 * HOUR_MS),
                fslot("slot_145", 6 * DAY_MS + 3 * HOUR_MS),
            ],
        },
    ]

    bookings = [
        {
            "id": "BK-1001",
            "offerId": "off_5",
            "slotId": "slot_902",
            "skillTitle": "Responsive CSS Grid & Flexbox",
            "learnerId": "mem_1",
            "mentorId": "mem_2",
            "startTimeMs": rounded_now - 3 * DAY_MS,
            "duration": 60,
            "creditCost": 3,
            "status": "Completed",
            "rating": 5,
            "createdAtMs": rounded_now - 4 * DAY_MS,
            "cancelledAtMs": None,
            "completedAtMs": rounded_now - 3 * DAY_MS + HOUR_MS,
        },
        {
            "id": "BK-1002",
            "offerId": "off_7",
            "slotId": "slot_903",
            "skillTitle": "Linear Algebra Matrix Intuition",
            "learnerId": "mem_2",
            "mentorId": "mem_3",
            "startTimeMs": rounded_now - 2 * DAY_MS - 3 * HOUR_MS,
            "duration": 60,
            "creditCost": 3,
            "status": "Completed",
            "rating": 4,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "cancelledAtMs": None,
            "completedAtMs": rounded_now - 2 * DAY_MS - 2 * HOUR_MS,
        },
        {
            "id": "BK-1003",
            "offerId": "off_11",
            "slotId": "slot_904",
            "skillTitle": "Mock Behavioral Interview Practice",
            "learnerId": "mem_3",
            "mentorId": "mem_4",
            "startTimeMs": rounded_now - 1 * DAY_MS - 4 * HOUR_MS,
            "duration": 60,
            "creditCost": 3,
            "status": "Completed",
            "rating": 5,
            "createdAtMs": rounded_now - 2 * DAY_MS,
            "cancelledAtMs": None,
            "completedAtMs": rounded_now - 1 * DAY_MS - 3 * HOUR_MS,
        },
        {
            "id": "BK-1004",
            "offerId": "off_1",
            "slotId": "slot_901",
            "skillTitle": "Python Debugging & Problem Solving",
            "learnerId": "mem_4",
            "mentorId": "mem_1",
            "startTimeMs": rounded_now - 2 * DAY_MS,
            "duration": 60,
            "creditCost": 3,
            "status": "Completed",
            "rating": 4,
            "createdAtMs": rounded_now - 3 * DAY_MS,
            "cancelledAtMs": None,
            "completedAtMs": rounded_now - 2 * DAY_MS + HOUR_MS,
        },
    ]

    ledger = [
        {"id": "TX-2001", "memberId": "mem_1", "type": "Booking", "amount": -3, "bookingId": "BK-1001", "description": "Booked: Responsive CSS Grid & Flexbox", "createdAtMs": rounded_now - 4 * DAY_MS},
        {"id": "TX-2002", "memberId": "mem_2", "type": "Teaching Earned", "amount": 3, "bookingId": "BK-1001", "description": "Earned teaching: Responsive CSS Grid & Flexbox", "createdAtMs": rounded_now - 3 * DAY_MS + HOUR_MS},
        {"id": "TX-2003", "memberId": "mem_2", "type": "Booking", "amount": -3, "bookingId": "BK-1002", "description": "Booked: Linear Algebra Matrix Intuition", "createdAtMs": rounded_now - 3 * DAY_MS},
        {"id": "TX-2004", "memberId": "mem_3", "type": "Teaching Earned", "amount": 3, "bookingId": "BK-1002", "description": "Earned teaching: Linear Algebra Matrix Intuition", "createdAtMs": rounded_now - 2 * DAY_MS - 2 * HOUR_MS},
        {"id": "TX-2005", "memberId": "mem_3", "type": "Booking", "amount": -3, "bookingId": "BK-1003", "description": "Booked: Mock Behavioral Interview Practice", "createdAtMs": rounded_now - 2 * DAY_MS},
        {"id": "TX-2006", "memberId": "mem_4", "type": "Teaching Earned", "amount": 3, "bookingId": "BK-1003", "description": "Earned teaching: Mock Behavioral Interview Practice", "createdAtMs": rounded_now - 1 * DAY_MS - 3 * HOUR_MS},
        {"id": "TX-2007", "memberId": "mem_4", "type": "Booking", "amount": -3, "bookingId": "BK-1004", "description": "Booked: Python Debugging & Problem Solving", "createdAtMs": rounded_now - 3 * DAY_MS},
        {"id": "TX-2008", "memberId": "mem_1", "type": "Teaching Earned", "amount": 3, "bookingId": "BK-1004", "description": "Earned teaching: Python Debugging & Problem Solving", "createdAtMs": rounded_now - 2 * DAY_MS + HOUR_MS},
    ]

    return {
        "version": 1,
        "activeMemberId": "mem_1",
        "idCounter": 3000,
        "members": members,
        "offers": offers,
        "bookings": bookings,
        "ledger": ledger,
    }


def write_seed_to_db(conn: sqlite3.Connection, base_now_ms: int | None = None) -> None:
    seed = build_seed_payload(base_now_ms)
    conn.execute("DELETE FROM ledger")
    conn.execute("DELETE FROM bookings")
    conn.execute("DELETE FROM offer_slots")
    conn.execute("DELETE FROM offers")
    conn.execute("DELETE FROM members")
    conn.execute("DELETE FROM app_meta")

    conn.executemany(
        "INSERT INTO app_meta (key, value) VALUES (?, ?)",
        [
            ("version", str(seed["version"])),
            ("active_member_id", seed["activeMemberId"]),
            ("id_counter", str(seed["idCounter"])),
        ],
    )
    conn.executemany(
        "INSERT INTO members (id, name, major, starting_credits) VALUES (?, ?, ?, ?)",
        [(m["id"], m["name"], m["major"], m["startingCredits"]) for m in seed["members"]],
    )
    for idx, offer in enumerate(seed["offers"]):
        conn.execute(
            """
            INSERT INTO offers (id, mentor_id, title, category, difficulty, duration, credit_cost, created_at_ms, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                offer["id"],
                offer["mentorId"],
                offer["title"],
                offer["category"],
                offer["difficulty"],
                offer["duration"],
                offer["creditCost"],
                offer["createdAtMs"],
                idx + 1,
            ),
        )
        conn.executemany(
            "INSERT INTO offer_slots (id, offer_id, start_time_ms, booked_by_booking_id) VALUES (?, ?, ?, ?)",
            [(s["id"], offer["id"], s["startTimeMs"], s["bookedByBookingId"]) for s in offer["slots"]],
        )
    conn.executemany(
        """
        INSERT INTO bookings (
            id, offer_id, slot_id, skill_title, learner_id, mentor_id,
            start_time_ms, duration, credit_cost, status, rating,
            created_at_ms, cancelled_at_ms, completed_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                b["id"], b["offerId"], b["slotId"], b["skillTitle"], b["learnerId"], b["mentorId"],
                b["startTimeMs"], b["duration"], b["creditCost"], b["status"], b["rating"],
                b["createdAtMs"], b["cancelledAtMs"], b["completedAtMs"],
            )
            for b in seed["bookings"]
        ],
    )
    conn.executemany(
        "INSERT INTO ledger (id, member_id, type, amount, booking_id, description, created_at_ms) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (t["id"], t["memberId"], t["type"], t["amount"], t["bookingId"], t["description"], t["createdAtMs"])
            for t in seed["ledger"]
        ],
    )


def ensure_initialized(conn: sqlite3.Connection) -> None:
    init_schema(conn)
    count = conn.execute("SELECT COUNT(*) FROM members").fetchone()[0]
    if count == 0:
        conn.execute("BEGIN IMMEDIATE")
        try:
            write_seed_to_db(conn)
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise


def export_state(conn: sqlite3.Connection) -> dict:
    meta_rows = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM app_meta").fetchall()}
    members = [
        {
            "id": r["id"],
            "name": r["name"],
            "major": r["major"],
            "startingCredits": r["starting_credits"],
        }
        for r in conn.execute("SELECT id, name, major, starting_credits FROM members ORDER BY rowid ASC").fetchall()
    ]

    slots_by_offer: dict[str, list[dict]] = {}
    for s in conn.execute(
        "SELECT id, offer_id, start_time_ms, booked_by_booking_id FROM offer_slots ORDER BY start_time_ms ASC"
    ).fetchall():
        slots_by_offer.setdefault(s["offer_id"], []).append(
            {
                "id": s["id"],
                "startTimeMs": s["start_time_ms"],
                "bookedByBookingId": s["booked_by_booking_id"],
            }
        )

    offers = [
        {
            "id": o["id"],
            "mentorId": o["mentor_id"],
            "title": o["title"],
            "category": o["category"],
            "difficulty": o["difficulty"],
            "duration": o["duration"],
            "creditCost": o["credit_cost"],
            "createdAtMs": o["created_at_ms"],
            "slots": slots_by_offer.get(o["id"], []),
        }
        for o in conn.execute(
            "SELECT id, mentor_id, title, category, difficulty, duration, credit_cost, created_at_ms FROM offers ORDER BY sort_order ASC, rowid ASC"
        ).fetchall()
    ]

    bookings = [
        {
            "id": b["id"],
            "offerId": b["offer_id"],
            "slotId": b["slot_id"],
            "skillTitle": b["skill_title"],
            "learnerId": b["learner_id"],
            "mentorId": b["mentor_id"],
            "startTimeMs": b["start_time_ms"],
            "duration": b["duration"],
            "creditCost": b["credit_cost"],
            "status": b["status"],
            "rating": b["rating"],
            "createdAtMs": b["created_at_ms"],
            "cancelledAtMs": b["cancelled_at_ms"],
            "completedAtMs": b["completed_at_ms"],
        }
        for b in conn.execute("SELECT * FROM bookings ORDER BY rowid ASC").fetchall()
    ]

    ledger = [
        {
            "id": t["id"],
            "memberId": t["member_id"],
            "type": t["type"],
            "amount": t["amount"],
            "bookingId": t["booking_id"],
            "description": t["description"],
            "createdAtMs": t["created_at_ms"],
        }
        for t in conn.execute("SELECT * FROM ledger ORDER BY rowid ASC").fetchall()
    ]

    active_id = meta_rows.get("active_member_id", "mem_1")
    if not any(m["id"] == active_id for m in members) and members:
        active_id = members[0]["id"]

    return {
        "version": int(meta_rows.get("version", "1")),
        "activeMemberId": active_id,
        "idCounter": int(meta_rows.get("id_counter", "3000")),
        "members": members,
        "offers": offers,
        "bookings": bookings,
        "ledger": ledger,
    }


def next_db_id(conn: sqlite3.Connection, prefix: str) -> str:
    row = conn.execute("SELECT value FROM app_meta WHERE key = 'id_counter'").fetchone()
    counter = int(row["value"]) if row else 3000
    if counter < 3000:
        counter = 3000
    while True:
        counter += 1
        candidate = f"{prefix}-{counter}"
        exists = (
            conn.execute("SELECT 1 FROM bookings WHERE id = ?", (candidate,)).fetchone()
            or conn.execute("SELECT 1 FROM ledger WHERE id = ?", (candidate,)).fetchone()
            or conn.execute("SELECT 1 FROM offers WHERE id = ?", (candidate,)).fetchone()
            or conn.execute("SELECT 1 FROM offer_slots WHERE id = ?", (candidate,)).fetchone()
        )
        if not exists:
            conn.execute(
                "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('id_counter', ?)",
                (str(counter),),
            )
            return candidate


def db_calculate_balance(conn: sqlite3.Connection, member_id: str) -> int:
    m = conn.execute("SELECT starting_credits FROM members WHERE id = ?", (member_id,)).fetchone()
    base = m["starting_credits"] if m else STARTING_CREDITS
    ledger_sum = conn.execute(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM ledger WHERE member_id = ?",
        (member_id,),
    ).fetchone()["total"]
    return int(base + ledger_sum)


def parse_slot_timestamp(val) -> int | None:
    if isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val):
        return int(val)
    if isinstance(val, str):
        trimmed = val.strip()
        if not trimmed:
            return None
        m = re.match(r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$", trimmed)
        if m:
            year, month, day, hour, minute = map(int, m.groups()[:5])
            second = int(m.group(6) or 0)
            try:
                dt = datetime(year, month, day, hour, minute, second)
                return int(dt.timestamp() * 1000)
            except ValueError:
                return None
        try:
            iso = trimmed[:-1] + "+00:00" if trimmed.endswith("Z") else trimmed
            dt = datetime.fromisoformat(iso)
            return int(dt.timestamp() * 1000)
        except ValueError:
            return None
    return None


def op_set_active_member(conn: sqlite3.Connection, payload: dict) -> dict:
    member_id = payload.get("memberId")
    member = conn.execute("SELECT id FROM members WHERE id = ?", (member_id,)).fetchone()
    if not member:
        return {"ok": False, "error": "Selected member does not exist."}
    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute(
            "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('active_member_id', ?)",
            (member_id,),
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return {"ok": True, "state": export_state(conn)}


def op_book_session(conn: sqlite3.Connection, payload: dict, current_now: int | None = None) -> dict:
    ts_now = current_now if current_now is not None else now_ms()
    learner_id = payload.get("learnerId")
    offer_id = payload.get("offerId")
    slot_id = payload.get("slotId")

    conn.execute("BEGIN IMMEDIATE")
    try:
        learner = conn.execute("SELECT * FROM members WHERE id = ?", (learner_id,)).fetchone()
        if not learner:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Selected learner account does not exist."}

        offer = conn.execute("SELECT * FROM offers WHERE id = ?", (offer_id,)).fetchone()
        if not offer:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Selected skill offer could not be found."}

        if offer["mentor_id"] == learner_id:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "You cannot book your own skill offer."}

        slot = conn.execute(
            "SELECT * FROM offer_slots WHERE id = ? AND offer_id = ?",
            (slot_id, offer_id),
        ).fetchone()
        if not slot:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Please select a valid time slot."}

        active_slot_booking = conn.execute(
            "SELECT 1 FROM bookings WHERE slot_id = ? AND status = 'Booked'",
            (slot_id,),
        ).fetchone()
        if slot["booked_by_booking_id"] or active_slot_booking:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "This time slot has already been booked."}

        if slot["start_time_ms"] <= ts_now:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "This time slot is in the past and cannot be booked."}

        active_bookings = conn.execute(
            "SELECT * FROM bookings WHERE learner_id = ? AND status = 'Booked'",
            (learner_id,),
        ).fetchall()
        if len(active_bookings) >= MAX_ACTIVE_BOOKINGS:
            conn.execute("ROLLBACK")
            return {
                "ok": False,
                "error": f"Booking limit reached: you already have {MAX_ACTIVE_BOOKINGS} active Booked sessions.",
            }

        new_start = slot["start_time_ms"]
        new_end = new_start + offer["duration"] * MINUTE_MS
        for existing in active_bookings:
            ex_start = existing["start_time_ms"]
            ex_end = ex_start + existing["duration"] * MINUTE_MS
            if new_start < ex_end and ex_start < new_end:
                conn.execute("ROLLBACK")
                return {
                    "ok": False,
                    "error": f'Time conflict: this slot overlaps with your booked session "{existing["skill_title"]}" ({existing["id"]}).',
                }

        balance = db_calculate_balance(conn, learner_id)
        if balance < offer["credit_cost"]:
            conn.execute("ROLLBACK")
            return {
                "ok": False,
                "error": f'Insufficient credits: this session costs {offer["credit_cost"]} credit(s), but your balance is {balance}.',
            }

        booking_id = next_db_id(conn, "BK")
        tx_id = next_db_id(conn, "TX")

        conn.execute(
            """
            INSERT INTO bookings (
                id, offer_id, slot_id, skill_title, learner_id, mentor_id,
                start_time_ms, duration, credit_cost, status, rating,
                created_at_ms, cancelled_at_ms, completed_at_ms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Booked', NULL, ?, NULL, NULL)
            """,
            (
                booking_id, offer["id"], slot["id"], offer["title"], learner_id, offer["mentor_id"],
                slot["start_time_ms"], offer["duration"], offer["credit_cost"], ts_now,
            ),
        )
        conn.execute(
            "INSERT INTO ledger (id, member_id, type, amount, booking_id, description, created_at_ms) VALUES (?, ?, 'Booking', ?, ?, ?, ?)",
            (tx_id, learner_id, -offer["credit_cost"], booking_id, f'Booked: {offer["title"]}', ts_now),
        )
        conn.execute(
            "UPDATE offer_slots SET booked_by_booking_id = ? WHERE id = ?",
            (booking_id, slot["id"]),
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    state = export_state(conn)
    booking = next(b for b in state["bookings"] if b["id"] == booking_id)
    tx = next(t for t in state["ledger"] if t["id"] == tx_id)
    return {
        "ok": True,
        "booking": booking,
        "transaction": tx,
        "state": state,
        "message": f'Booking confirmed! Booking ID: {booking_id} ({offer["credit_cost"]} credit(s) deducted).',
    }


def op_cancel_session(conn: sqlite3.Connection, payload: dict, current_now: int | None = None) -> dict:
    ts_now = current_now if current_now is not None else now_ms()
    actor_id = payload.get("actorId")
    booking_id = payload.get("bookingId")

    conn.execute("BEGIN IMMEDIATE")
    try:
        booking = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not booking:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Booking could not be found."}

        if booking["learner_id"] != actor_id:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Only the learner who booked this session can cancel it."}

        if booking["status"] == "Cancelled":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "This session has already been cancelled."}

        if booking["status"] == "Completed":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Completed sessions cannot be cancelled or refunded."}

        if booking["status"] != "Booked":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Only sessions with status Booked can be cancelled."}

        already_refunded = conn.execute(
            "SELECT 1 FROM ledger WHERE booking_id = ? AND type = 'Refund'",
            (booking_id,),
        ).fetchone()
        if already_refunded:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "A refund has already been recorded for this booking."}

        ms_until_start = booking["start_time_ms"] - ts_now
        refund_amount = booking["credit_cost"] if ms_until_start >= TWO_HOURS_MS else int(math.floor(booking["credit_cost"] * 0.5))
        tx_id = next_db_id(conn, "TX")

        conn.execute(
            "INSERT INTO ledger (id, member_id, type, amount, booking_id, description, created_at_ms) VALUES (?, ?, 'Refund', ?, ?, ?, ?)",
            (tx_id, booking["learner_id"], refund_amount, booking_id, f'Refund: {booking["skill_title"]}', ts_now),
        )
        conn.execute(
            "UPDATE bookings SET status = 'Cancelled', cancelled_at_ms = ? WHERE id = ?",
            (ts_now, booking_id),
        )
        conn.execute(
            "UPDATE offer_slots SET booked_by_booking_id = NULL WHERE id = ? AND booked_by_booking_id = ?",
            (booking["slot_id"], booking_id),
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    state = export_state(conn)
    updated_booking = next(b for b in state["bookings"] if b["id"] == booking_id)
    tx = next(t for t in state["ledger"] if t["id"] == tx_id)
    return {
        "ok": True,
        "booking": updated_booking,
        "refundAmount": refund_amount,
        "transaction": tx,
        "state": state,
        "message": f"Session {booking_id} cancelled. Refund issued: {refund_amount} credit(s).",
    }


def op_complete_session(conn: sqlite3.Connection, payload: dict, current_now: int | None = None) -> dict:
    ts_now = current_now if current_now is not None else now_ms()
    mentor_id = payload.get("mentorId")
    booking_id = payload.get("bookingId")

    conn.execute("BEGIN IMMEDIATE")
    try:
        booking = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not booking:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Booking could not be found."}

        offer = conn.execute("SELECT * FROM offers WHERE id = ?", (booking["offer_id"],)).fetchone()
        if not offer or offer["mentor_id"] != mentor_id or booking["mentor_id"] != mentor_id:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "You can only mark your own offered sessions as completed."}

        if booking["status"] == "Cancelled":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Cancelled sessions cannot be marked completed."}

        if booking["status"] == "Completed":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "This session has already been marked completed."}

        if booking["status"] != "Booked":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Only sessions with status Booked can be completed."}

        if booking["start_time_ms"] > ts_now:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Cannot complete this session before its scheduled start time."}

        already_credited = conn.execute(
            "SELECT 1 FROM ledger WHERE booking_id = ? AND type = 'Teaching Earned'",
            (booking_id,),
        ).fetchone()
        if already_credited:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Credits for this session have already been awarded."}

        tx_id = next_db_id(conn, "TX")
        conn.execute(
            "INSERT INTO ledger (id, member_id, type, amount, booking_id, description, created_at_ms) VALUES (?, ?, 'Teaching Earned', ?, ?, ?, ?)",
            (tx_id, mentor_id, booking["credit_cost"], booking_id, f'Earned teaching: {booking["skill_title"]}', ts_now),
        )
        conn.execute(
            "UPDATE bookings SET status = 'Completed', completed_at_ms = ? WHERE id = ?",
            (ts_now, booking_id),
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    state = export_state(conn)
    updated_booking = next(b for b in state["bookings"] if b["id"] == booking_id)
    tx = next(t for t in state["ledger"] if t["id"] == tx_id)
    return {
        "ok": True,
        "booking": updated_booking,
        "earnedAmount": updated_booking["creditCost"],
        "transaction": tx,
        "state": state,
        "message": f'Session {booking_id} marked Completed! Earned +{updated_booking["creditCost"]} credit(s).',
    }


def op_submit_rating(conn: sqlite3.Connection, payload: dict) -> dict:
    learner_id = payload.get("learnerId")
    booking_id = payload.get("bookingId")
    raw_rating = payload.get("rating")

    try:
        parsed_rating = int(raw_rating)
    except (TypeError, ValueError):
        parsed_rating = -1

    conn.execute("BEGIN IMMEDIATE")
    try:
        booking = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not booking:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Booking could not be found."}

        if booking["learner_id"] != learner_id:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Only the learner who attended this session can rate it."}

        if booking["status"] != "Completed":
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "You can only rate a session after it has been Completed."}

        if booking["rating"] is not None:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "You have already submitted a rating for this session."}

        if str(raw_rating).strip() != str(parsed_rating) or parsed_rating < 1 or parsed_rating > 5:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Rating must be a whole number from 1 to 5."}

        conn.execute("UPDATE bookings SET rating = ? WHERE id = ?", (parsed_rating, booking_id))
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    state = export_state(conn)
    updated_booking = next(b for b in state["bookings"] if b["id"] == booking_id)
    return {
        "ok": True,
        "booking": updated_booking,
        "state": state,
        "message": f'Thank you! Submitted {parsed_rating}/5 rating for {updated_booking["skillTitle"]}.',
    }


def op_create_offer(conn: sqlite3.Connection, payload: dict, current_now: int | None = None) -> dict:
    ts_now = current_now if current_now is not None else now_ms()
    mentor_id = payload.get("mentorId")
    title = payload.get("title").strip() if isinstance(payload.get("title"), str) else ""
    category = payload.get("category")
    difficulty = payload.get("difficulty")

    try:
        duration = int(payload.get("duration"))
    except (TypeError, ValueError):
        duration = -1

    try:
        credit_cost_raw = payload.get("creditCost")
        credit_cost = int(credit_cost_raw)
        if isinstance(credit_cost_raw, str) and credit_cost_raw.strip() != str(credit_cost):
            credit_cost = -1
        if isinstance(credit_cost_raw, float) and not credit_cost_raw.is_integer():
            credit_cost = -1
    except (TypeError, ValueError):
        credit_cost = -1

    raw_slots = payload.get("slotDateTimes")
    if not isinstance(raw_slots, list):
        raw_slots = []

    conn.execute("BEGIN IMMEDIATE")
    try:
        mentor = conn.execute("SELECT id FROM members WHERE id = ?", (mentor_id,)).fetchone()
        if not mentor:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Active mentor member could not be found."}

        if not title or len(title) < 3:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Please enter a skill title (at least 3 characters)."}

        if category not in CATEGORIES:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Please select a valid category."}

        if difficulty not in DIFFICULTIES:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Please select a valid difficulty level."}

        if duration not in DURATIONS:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Duration must be 30 or 60 minutes."}

        if credit_cost < 1 or credit_cost > 5:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Credit cost must be a whole number between 1 and 5."}

        if len(raw_slots) == 0:
            conn.execute("ROLLBACK")
            return {"ok": False, "error": "Please add at least one future time slot."}

        seen = set()
        valid_slots = []
        for idx, raw in enumerate(raw_slots):
            ts = parse_slot_timestamp(raw)
            if ts is None:
                conn.execute("ROLLBACK")
                return {"ok": False, "error": f"Time slot #{idx + 1} is missing or has an invalid date/time."}
            if ts <= ts_now:
                conn.execute("ROLLBACK")
                return {"ok": False, "error": f"Time slot #{idx + 1} must be strictly in the future."}
            if ts in seen:
                conn.execute("ROLLBACK")
                return {"ok": False, "error": "Duplicate time slots are not allowed on the same offer."}
            seen.add(ts)
            valid_slots.append(ts)

        valid_slots.sort()
        min_order = conn.execute("SELECT COALESCE(MIN(sort_order), 1) FROM offers").fetchone()[0]
        offer_id = next_db_id(conn, "off")
        conn.execute(
            """
            INSERT INTO offers (id, mentor_id, title, category, difficulty, duration, credit_cost, created_at_ms, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (offer_id, mentor_id, title, category, difficulty, duration, credit_cost, ts_now, min_order - 1),
        )
        for ts in valid_slots:
            slot_id = next_db_id(conn, "slot")
            conn.execute(
                "INSERT INTO offer_slots (id, offer_id, start_time_ms, booked_by_booking_id) VALUES (?, ?, ?, NULL)",
                (slot_id, offer_id, ts),
            )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    state = export_state(conn)
    offer = next(o for o in state["offers"] if o["id"] == offer_id)
    return {
        "ok": True,
        "offer": offer,
        "state": state,
        "message": f'Published "{offer["title"]}" with {len(offer["slots"])} future time slot(s).',
    }


def op_reset_demo(conn: sqlite3.Connection, base_now_ms: int | None = None) -> dict:
    conn.execute("BEGIN IMMEDIATE")
    try:
        write_seed_to_db(conn, base_now_ms)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return {"ok": True, "state": export_state(conn), "message": "Demo data has been reset to its original state."}


class BetterTogetherHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def _send_json(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > 1024 * 1024:
            return {}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    def _is_forbidden_static(self, req_path: str) -> bool:
        clean = req_path.lstrip("/")
        if clean.endswith(".db") or clean.endswith(".db-wal") or clean.endswith(".db-shm") or clean == "server.py" or clean.startswith("."):
            return True
        return False

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json(HTTPStatus.OK, {"ok": True, "database": "sqlite", "file": os.path.basename(DB_PATH)})
            return

        if path == "/api/state":
            with DB_LOCK:
                conn = get_conn()
                try:
                    ensure_initialized(conn)
                    state = export_state(conn)
                finally:
                    conn.close()
            self._send_json(HTTPStatus.OK, {"ok": True, "state": state})
            return

        if self._is_forbidden_static(path):
            self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
            return

        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        payload = self._read_json()
        if payload is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON request body."})
            return

        with DB_LOCK:
            conn = get_conn()
            try:
                ensure_initialized(conn)
                if path == "/api/active-member":
                    res = op_set_active_member(conn, payload)
                elif path == "/api/bookings":
                    res = op_book_session(conn, payload)
                elif path == "/api/bookings/cancel":
                    res = op_cancel_session(conn, payload)
                elif path == "/api/bookings/complete":
                    res = op_complete_session(conn, payload)
                elif path == "/api/bookings/rate":
                    res = op_submit_rating(conn, payload)
                elif path == "/api/offers":
                    res = op_create_offer(conn, payload)
                elif path == "/api/reset":
                    res = op_reset_demo(conn)
                else:
                    res = {"ok": False, "error": "Unknown API endpoint."}
                    self._send_json(HTTPStatus.NOT_FOUND, res)
                    return
            finally:
                conn.close()

        status = HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST
        self._send_json(status, res)


def run_server(port: int = DEFAULT_PORT) -> None:
    with DB_LOCK:
        conn = get_conn()
        try:
            ensure_initialized(conn)
        finally:
            conn.close()

    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer(("127.0.0.1", port), BetterTogetherHandler)
    print(f"BETTER TOGETHER. running on http://127.0.0.1:{port}/ (SQLite DB: {DB_PATH})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    port_arg = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    run_server(port_arg)
