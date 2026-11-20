"""Shared fixtures and payload builders for downloader tests."""

PLAYLIST_URL = "https://www.youtube.com/playlist?list=PL123"
VIP_UPSELL_MARKER = "Unlock the full playlist"


def _playlist_payload(tracks: int = 5, total: int = 12) -> dict:
    """Minimal playlist dict as returned by YtDlpService.extract_playlist."""
    return {
        "is_playlist": True,
        "playlist_title": "Best Synthwave Mix",
        "playlist_uploader": "Hataro Music",
        "total_count": total,
        "fetched_count": tracks,
        "max_items": None,
        "is_truncated": total > tracks,
        "tracks": [
            {
                "id": f"t{i}",
                "title": f"Playlist Track {i}",
                "uploader": "Hataro Music",
                "duration": 60,
                "duration_display": "01:00",
                "thumbnail": "",
                "url": f"https://www.youtube.com/watch?v=t{i}",
                "webpage_url": f"https://www.youtube.com/watch?v=t{i}",
            }
            for i in range(1, tracks + 1)
        ],
    }
