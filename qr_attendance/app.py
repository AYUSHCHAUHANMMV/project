import csv
import io
import sqlite3
import uuid
from datetime import datetime
from flask import Flask, render_template, request, jsonify, Response

app = Flask(__name__)
DB_NAME = "attendance.db"


def init_db():
    with sqlite3.connect(DB_NAME) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                faculty_name TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                student_name TEXT NOT NULL,
                roll_number TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                UNIQUE(session_id, roll_number),
                FOREIGN KEY(session_id) REFERENCES sessions(session_id)
            )
        """)


@app.route("/")
def admin_dashboard():
    return render_template("admin.html")


@app.route("/attend")
@app.route("/attend/<session_id>")
def student_page(session_id=""):
    subject = ""
    if session_id:
        with sqlite3.connect(DB_NAME) as conn:
            row = conn.execute(
                "SELECT subject FROM sessions WHERE session_id = ?", (session_id,)
            ).fetchone()
            if row:
                subject = row[0]
    return render_template("student.html", session_id=session_id, subject=subject)


@app.route("/api/create-session", methods=["POST"])
def create_session():
    data = request.get_json() or {}
    subject = data.get("subject", "").strip() or "General Lecture"
    faculty_name = data.get("faculty_name", "").strip()
    session_id = f"ATT-{uuid.uuid4().hex[:6].upper()}"
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with sqlite3.connect(DB_NAME) as conn:
        conn.execute(
            "INSERT INTO sessions (session_id, subject, faculty_name, created_at) VALUES (?, ?, ?, ?)",
            (session_id, subject, faculty_name, created_at)
        )

    return jsonify({
        "session_id": session_id,
        "subject": subject,
        "faculty_name": faculty_name,
        "created_at": created_at
    })


@app.route("/api/sessions", methods=["GET"])
def get_sessions():
    with sqlite3.connect(DB_NAME) as conn:
        rows = conn.execute("""
            SELECT s.session_id, s.subject, s.faculty_name, s.created_at, COUNT(a.id) as present_count
            FROM sessions s
            LEFT JOIN attendance a ON s.session_id = a.session_id
            GROUP BY s.session_id
            ORDER BY s.created_at DESC
        """).fetchall()

    return jsonify([
        {
            "session_id": r[0],
            "subject": r[1],
            "faculty_name": r[2],
            "created_at": r[3],
            "present_count": r[4]
        }
        for r in rows
    ])


@app.route("/api/submit-attendance", methods=["POST"])
def submit_attendance():
    data = request.get_json() or {}
    session_id = data.get("session_id", "").strip().upper()
    student_name = data.get("student_name", "").strip()
    roll_number = data.get("roll_number", "").strip().upper()

    if not session_id or not student_name or not roll_number:
        return jsonify({
            "status": "error",
            "message": "Session code, student name, and roll number are all required."
        }), 400

    with sqlite3.connect(DB_NAME) as conn:
        session = conn.execute(
            "SELECT subject FROM sessions WHERE session_id = ?", (session_id,)
        ).fetchone()

        if not session:
            return jsonify({
                "status": "error",
                "message": "Invalid or expired attendance QR session."
            }), 404

        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        try:
            conn.execute(
                "INSERT INTO attendance (session_id, student_name, roll_number, timestamp) VALUES (?, ?, ?, ?)",
                (session_id, student_name, roll_number, timestamp)
            )
            return jsonify({
                "status": "success",
                "message": f"Attendance recorded for {student_name} ({roll_number}) in {session[0]}.",
                "subject": session[0],
                "timestamp": timestamp
            })
        except sqlite3.IntegrityError:
            return jsonify({
                "status": "duplicate",
                "message": f"Roll number {roll_number} is already marked present for this session."
            }), 409


@app.route("/api/records", methods=["GET"])
def get_records():
    with sqlite3.connect(DB_NAME) as conn:
        rows = conn.execute("""
            SELECT a.id, a.roll_number, a.student_name, s.subject, a.session_id, a.timestamp
            FROM attendance a
            JOIN sessions s ON a.session_id = s.session_id
            ORDER BY a.id DESC
        """).fetchall()

    return jsonify([
        {
            "id": r[0],
            "roll_number": r[1],
            "student_name": r[2],
            "subject": r[3],
            "session_id": r[4],
            "timestamp": r[5]
        }
        for r in rows
    ])


@app.route("/api/export-csv", methods=["GET"])
def export_csv():
    with sqlite3.connect(DB_NAME) as conn:
        rows = conn.execute("""
            SELECT a.roll_number, a.student_name, s.subject, a.session_id, a.timestamp
            FROM attendance a
            JOIN sessions s ON a.session_id = s.session_id
            ORDER BY a.id DESC
        """).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Roll Number", "Student Name", "Subject", "Session ID", "Date & Time"])
    writer.writerows(rows)

    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=attendance_records.csv"}
    )


if __name__ == "__main__":
    init_db()
    # host="0.0.0.0" allows smartphones on the same Wi-Fi network to connect
    app.run(host="0.0.0.0", port=5000, debug=True)
