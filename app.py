import os
import asyncio
import threading
from flask import Flask, render_template, jsonify, request, send_file, Response
from database import init_db, get_all_videos, set_watched, get_video_by_message_id
from telegram_client import (
    ensure_connected,
    complete_auth,
    fetch_videos,
    start_download_thread,
    download_progress,
    client,
    loop,
    DOWNLOAD_PATH,
)

app = Flask(__name__)


def start_loop_thread():
    def run():
        asyncio.set_event_loop(loop)
        loop.run_forever()
    t = threading.Thread(target=run, daemon=True)
    t.start()


def run_async(coro):
    future = asyncio.run_coroutine_threadsafe(coro, loop)
    return future.result()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/auth/status")
def auth_status():
    try:
        run_async(ensure_connected())
        return jsonify({"authenticated": True})
    except Exception as e:
        if "AUTH_REQUIRED" in str(e):
            return jsonify({"authenticated": False, "needs": "code"})
        return jsonify({"authenticated": False, "error": str(e)})


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.json
    code = data.get("code")
    password = data.get("password")
    try:
        run_async(complete_auth(code, password))
        return jsonify({"success": True})
    except Exception as e:
        if "2FA_REQUIRED" in str(e):
            return jsonify({"success": False, "needs": "password"})
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/videos")
def list_videos():
    return jsonify(get_all_videos())


@app.route("/api/videos/fetch")
def fetch_videos_route():
    try:
        run_async(fetch_videos())
        return jsonify({"success": True, "videos": get_all_videos()})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/api/videos/<int:message_id>/download", methods=["POST"])
def download_video_route(message_id):
    start_download_thread(message_id)
    return jsonify({"success": True, "message": "Download started"})


@app.route("/api/downloads/progress")
def downloads_progress():
    return jsonify(download_progress)


@app.route("/api/videos/<int:message_id>/watch", methods=["POST"])
def toggle_watched(message_id):
    data = request.json or {}
    watched = data.get("watched", True)
    set_watched(message_id, watched)
    return jsonify({"success": True})


@app.route("/api/videos/<int:message_id>/serve")
def serve_video(message_id):
    video = get_video_by_message_id(message_id)
    if video and video["downloaded"] and video["download_path"] and os.path.exists(video["download_path"]):
        return send_file(
            os.path.abspath(video["download_path"]),
            mimetype=video.get("mime_type", "video/mp4"),
        )
    return jsonify({"error": "Video not downloaded"}), 404


if __name__ == "__main__":
    init_db()
    start_loop_thread()
    run_async(client.connect())
    print("App running at http://localhost:5000")
    app.run(debug=False, port=5000)
