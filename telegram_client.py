import os
import asyncio
import threading
from telethon import TelegramClient
from telethon.tl.types import DocumentAttributeVideo, DocumentAttributeFilename
from dotenv import load_dotenv
from database import upsert_video, set_downloaded

load_dotenv()

API_ID = int(os.getenv("API_ID"))
API_HASH = os.getenv("API_HASH")
CANAL = int(os.getenv("CANAL"))
PHONE = os.getenv("PHONE")
DOWNLOAD_PATH = os.getenv("DOWNLOAD_PATH", "./downloads")

SESSION_PATH = os.path.join(os.path.dirname(__file__), "session")

loop = asyncio.new_event_loop()
asyncio.set_event_loop(loop)
client = TelegramClient(SESSION_PATH, API_ID, API_HASH, loop=loop)


async def ensure_connected():
    if not client.is_connected():
        await client.connect()
    if not await client.is_user_authorized():
        await client.send_code_request(PHONE)
        raise Exception("AUTH_REQUIRED")


async def complete_auth(code=None, password=None):
    if password and not code:
        await client.sign_in(password=password)
        return

    try:
        await client.sign_in(PHONE, code)
    except Exception as e:
        if "Two-steps verification" in str(e) or "SessionPasswordNeeded" in str(e):
            raise Exception("2FA_REQUIRED")
        else:
            raise


async def fetch_videos():
    await ensure_connected()
    videos = []
    async for message in client.iter_messages(CANAL):
        if message.video or (message.document and message.document.mime_type and message.document.mime_type.startswith("video/")):
            doc = message.video or message.document
            file_name = None
            duration = 0

            for attr in doc.attributes:
                if isinstance(attr, DocumentAttributeFilename):
                    file_name = attr.file_name
                elif isinstance(attr, DocumentAttributeVideo):
                    duration = attr.duration

            if not file_name:
                file_name = f"video_{message.id}.mp4"

            video_data = {
                "message_id": message.id,
                "file_name": file_name,
                "file_size": doc.size,
                "duration": duration,
                "date": message.date.isoformat(),
                "mime_type": doc.mime_type,
            }
            upsert_video(video_data)
            videos.append(video_data)

    return videos


download_progress = {}


async def _fast_download(message_id):
    """Download using large 512KB chunks for faster speed."""
    if not client.is_connected():
        await client.connect()

    os.makedirs(DOWNLOAD_PATH, exist_ok=True)
    message = await client.get_messages(CANAL, ids=message_id)
    if not message or not (message.video or message.document):
        raise Exception("Video not found")

    doc = message.video or message.document
    file_name = None
    for attr in doc.attributes:
        if isinstance(attr, DocumentAttributeFilename):
            file_name = attr.file_name
            break
    if not file_name:
        file_name = f"video_{message_id}.mp4"

    file_size = doc.size or 0
    file_path = os.path.join(DOWNLOAD_PATH, file_name)
    download_progress[message_id] = {
        "percent": 0, "status": "downloading", "file_name": file_name
    }

    def on_progress(received, total):
        pct = int((received / (total or file_size or 1)) * 100)
        download_progress[message_id]["percent"] = pct

    await client.download_file(
        doc,
        file_path,
        part_size_kb=512,
        file_size=file_size,
        progress_callback=on_progress,
    )

    set_downloaded(message_id, file_path)
    download_progress[message_id] = {
        "percent": 100, "status": "completed", "file_name": file_name
    }


def start_download_thread(message_id):
    download_progress[message_id] = {
        "percent": 0, "status": "starting",
        "file_name": "", "speed": ""
    }

    def run():
        try:
            future = asyncio.run_coroutine_threadsafe(_fast_download(message_id), loop)
            future.result()
        except Exception as e:
            download_progress[message_id] = {
                "percent": 0, "status": "error",
                "error": str(e), "file_name": ""
            }

    t = threading.Thread(target=run, daemon=True)
    t.start()
