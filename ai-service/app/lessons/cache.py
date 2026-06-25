"""In-memory lesson cache keyed by content_hash.

Placeholder for the real cache: the Postgres `generated_contents` table has a
UNIQUE `content_hash` column (see backend migrations). Swap get()/put() for a
DB-backed lookup when persistence lands.
"""

from threading import Lock

_store: dict[str, dict] = {}
_lock = Lock()


def get(content_hash: str) -> dict | None:
    with _lock:
        return _store.get(content_hash)


def put(content_hash: str, content: dict) -> None:
    with _lock:
        _store[content_hash] = content
