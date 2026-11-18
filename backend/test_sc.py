import os, sys
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

import yt_dlp

# Try a popular track that DEFINITELY still exists
urls = [
    "https://soundcloud.com/octobersveryown/drake-jimmy-cooks-ft-21-savage",
    "https://soundcloud.com/edsheeran/shape-of-you",
    "https://soundcloud.com/search/sounds?q=lo-fi",
]

ydl_opts = {
    "quiet": True,
    "no_warnings": True,
    "noplaylist": True,
    "skip_download": True,
}

for url in urls:
    print(f"\nTesting: {url}")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            if info:
                print(f"  OK! Title: {info.get('title', 'N/A')}")
                fmts = info.get("formats", [])
                print(f"  Formats: {len(fmts)}")
            else:
                print("  No info")
    except Exception as e:
        print(f"  FAIL: {e}")
