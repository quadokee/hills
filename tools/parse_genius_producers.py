import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter

ROOT = __file__.rsplit("/tools/", 1)[0]
NOMINEES = ROOT + "/data/nominees.json"
LINEUP = ROOT + "/data/lineup.json"
OUT = ROOT + "/data/producers.json"
TOKEN = os.environ.get("GENIUS_TOKEN", "")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122 Safari/537.36"}

SEED_ARTISTS = [
    "MACAN", "Miyagi", "тёмный принц", "Heronwater", "Basta", "Скриптонит", "Oxxxymiron", "Хаски",
    "Big Baby Tape", "Kizaru", "FACE", "ЛСП", "Платина", "GONE.Fludd", "Boulevard Depo", "madk1d",
    "Tewiq", "Слава КПСС", "LIL KRYSTALLL", "Кишлак", "Овсянкин", "ЗАМАЙ", "Полка", "ЦУЕФА", "MIA BOYKA",
    "Toxi$", "Дора", "SQWORE", "SALUKI", "Чипинкос", "королевский XVII", "Villian", "5opka", "Влад Раговский",
    "МЕЛСТРОЙ", "СЕРЕГА ПИРАТ", "rejiboi", "ENZRO", "Gazan", "Онда Андар", "k0vertessence", "gotlibgotlibgotlib",
]
SKIP_PRODUCERS = {"", "genius", "unknown"}


def api(path, params=None):
    query = dict(params or {})
    query["access_token"] = TOKEN
    url = f"https://api.genius.com{path}?{urllib.parse.urlencode(query)}"
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.loads(res.read().decode())


def norm(text):
    return re.sub(r"[^a-zа-яё0-9]+", "", (text or "").lower())


def collect_names():
    names = list(SEED_ARTISTS)
    for path, key in ((LINEUP, "lineups"), (NOMINEES, "nominations")):
        try:
            data = json.load(open(path, encoding="utf-8"))
        except Exception:
            continue
        for items in (data.get(key) or {}).values():
            for item in items:
                for value in (item.get("name"), item.get("sub")):
                    if not value:
                        continue
                    for part in re.split(r"[,&×/]| feat\.? | ft\.? | x ", value):
                        part = part.strip()
                        if len(part) >= 2 and part not in names:
                            names.append(part)
    return names


def deezer_photo(name):
    try:
        data = json.loads(urllib.request.urlopen(urllib.request.Request(
            "https://api.deezer.com/search/artist?" + urllib.parse.urlencode({"q": name, "limit": 3}), headers=UA
        ), timeout=12).read().decode())
    except Exception:
        return ""
    for row in data.get("data", []):
        if (row.get("name") or "").lower() == name.lower():
            pic = row.get("picture_xl") or ""
            return "" if "/artist//" in pic else pic
    return ""


def main():
    if not TOKEN:
        print("GENIUS_TOKEN не задан. Экспортируй токен Genius API: export GENIUS_TOKEN=...", file=sys.stderr)
        return 1
    artists = collect_names()
    song_ids = {}
    for artist in artists:
        try:
            data = api("/search", {"q": artist, "per_page": "10"})
        except Exception:
            time.sleep(1)
            continue
        for hit in data.get("response", {}).get("hits", []):
            if hit.get("type") != "song":
                continue
            result = hit.get("result") or {}
            sid = result.get("id")
            if sid and sid not in song_ids:
                song_ids[sid] = result.get("title", "")
        time.sleep(0.35)

    counter = Counter()
    examples = {}
    for sid, title in song_ids.items():
        try:
            data = api(f"/songs/{sid}", {"text_format": "plain"})
        except Exception:
            time.sleep(1)
            continue
        song = data.get("response", {}).get("song", {})
        producers = []
        for key in ("producer_artists", "writer_artists"):
            for artist in song.get(key) or []:
                producers.append((artist.get("name") or "").strip())
        for name in producers:
            if not name or norm(name) in SKIP_PRODUCERS:
                continue
            counter[name] += 1
            examples.setdefault(name, title)
        time.sleep(0.35)

    out = []
    for name, count in counter.most_common(200):
        if count < 1:
            continue
        out.append({
            "name": name,
            "count": count,
            "track": examples.get(name, ""),
            "photo": deezer_photo(name),
            "source": "genius",
        })
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"producers": out}, fh, ensure_ascii=False, indent=2)
    print(f"artists: {len(artists)}, songs: {len(song_ids)}, producers: {len(out)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
