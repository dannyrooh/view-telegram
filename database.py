import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "videos.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS videos (
            id INTEGER PRIMARY KEY,
            message_id INTEGER UNIQUE NOT NULL,
            file_name TEXT,
            file_size INTEGER,
            duration INTEGER,
            date TEXT,
            mime_type TEXT,
            watched INTEGER DEFAULT 0,
            downloaded INTEGER DEFAULT 0,
            download_path TEXT
        )
    """)
    conn.commit()
    conn.close()


def upsert_video(video_data):
    conn = get_connection()
    conn.execute("""
        INSERT INTO videos (message_id, file_name, file_size, duration, date, mime_type)
        VALUES (:message_id, :file_name, :file_size, :duration, :date, :mime_type)
        ON CONFLICT(message_id) DO UPDATE SET
            file_name = :file_name,
            file_size = :file_size,
            duration = :duration,
            date = :date,
            mime_type = :mime_type
    """, video_data)
    conn.commit()
    conn.close()


def get_all_videos():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM videos ORDER BY date ASC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def set_watched(message_id, watched=True):
    conn = get_connection()
    conn.execute("UPDATE videos SET watched = ? WHERE message_id = ?", (1 if watched else 0, message_id))
    conn.commit()
    conn.close()


def set_downloaded(message_id, path):
    conn = get_connection()
    conn.execute("UPDATE videos SET downloaded = 1, download_path = ? WHERE message_id = ?", (path, message_id))
    conn.commit()
    conn.close()


def get_video_by_message_id(message_id):
    conn = get_connection()
    row = conn.execute("SELECT * FROM videos WHERE message_id = ?", (message_id,)).fetchone()
    conn.close()
    return dict(row) if row else None
