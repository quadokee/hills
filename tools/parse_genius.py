import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = __file__.rsplit("/tools/", 1)[0]
NOMINEES = ROOT + "/data/nominees.json"
OUT = ROOT + "/data/genius_credits.json"
TOKEN = os.environ.get("GENIUS_TOKEN", "")


def api(path, params):
    params = dict(params)
    params["access_token"] = TOKEN
    url = f"https://api.genius.com{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "HillsAwards/1.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.loads(res.read().decode())


def split_name(text):
    return [part.strip() for part in text.replace(" & ", ", ").split(",") if part.strip()]


def parse_song(song_id):
    data = api(f"/songs/{song_id}", {"text_format": "plain"})
    song = data.get("response", {}).get("song", {})
    return {
        "title": song.get("title", ""),
        "artists": [a.get("name", "") for a in song.get("artist_names", "").split(", ") if a],
        "features": [a.get("name", "") for a in song.get("featured_artists", [])] if isinstance(song.get("featured_artists"), list) else [],
        "producers": [a.get("name", "") for a in song.get("producer_artists", [])] if isinstance(song.get("producer_artists"), list) else [],
        "album": ((song.get("album") or {}).get("name") or ""),
        "cover": ((song.get("album") or {}).get("cover_art_url") or ""),
        "url": song.get("url", ""),
    }


def search_song(query):
    data = api("/search", {"q": query})
    hits = data.get("response", {}).get("hits", [])
    songs = [h for h in hits if h.get("type") == "song"]
    if not songs:
        return None
    return songs[0]["result"]["id"]


def main():
    if not TOKEN:
        print("GENIUS_TOKEN не задан — пропуск. Экспортируй токен Genius API и повтори.", file=sys.stderr)
        return 1
    data = json.load(open(NOMINEES, encoding="utf-8"))
    credits = {}
    for nom in ("album", "track", "hype"):
        for item in data["nominations"].get(nom, []):
            query = f"{item['name']} {item['sub']}"
            try:
                song_id = search_song(query)
                if not song_id:
                    continue
                credits[f"{nom}:{item['sourceId']}"] = parse_song(song_id)
            except Exception as error:
                print(f"skip {query}: {error}", file=sys.stderr)
            time.sleep(0.4)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(credits, fh, ensure_ascii=False, indent=2)
    print(f"credits: {len(credits)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
