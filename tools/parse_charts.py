import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import date

ROOT = __file__.rsplit("/tools/", 1)[0]
OUT = ROOT + "/data/nominees.json"
ARTISTS = ROOT + "/data/artists.json"
STOREFRONTS = ["ru", "kz", "ua", "by"]
SEASON_START = "2026-01-01"
SEASON_END = date.today().isoformat()
CYR = re.compile(r"[А-Яа-яЁёІіЇїЄєҐґ]")
SEASONAL = re.compile(r"рождеств|нов(ый|ого) год|дед мороз|christmas|new year|новогодн|last christmas", re.I)
BAD_TITLE = re.compile(r"\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b", re.I)
DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})")


def parse_iso_date(value):
    if not isinstance(value, str):
        return None
    match = DATE_RE.match(value.strip())
    if not match:
        return None
    try:
        return date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
    except ValueError:
        return None


def is_strict_2026_release(item):
    raw = item.get("release") or item.get("releaseDate") or item.get("release_date") or item.get("released")
    parsed = parse_iso_date(raw)
    if not parsed:
        return False
    return parsed.year == 2026


def is_junk_title(title):
    return bool(BAD_TITLE.search(title or ""))


def is_album_eligible(title, collection_type=None, track_count=None):
    if is_junk_title(title):
        return False
    if collection_type and collection_type.lower() != "album":
        return False
    if isinstance(track_count, int) and track_count < 6:
        return False
    return True


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.loads(res.read().decode())


def upscale(url):
    return (url or "").replace("170x170bb", "600x600bb").replace("100x100bb", "600x600bb")


def is_cis(name, artist, genre):
    text = f"{name} {artist}"
    return bool(CYR.search(text)) or "русском" in genre.lower()


def collect_chart():
    pool = {}
    for store in STOREFRONTS:
        try:
            data = get(f"https://itunes.apple.com/{store}/rss/topsongs/limit=100/json")
        except Exception:
            continue
        for pos, entry in enumerate(data.get("feed", {}).get("entry", []), start=1):
            released = entry.get("im:releaseDate", {}).get("label", "")[:10]
            if not (SEASON_START <= released <= SEASON_END):
                continue
            name = entry.get("im:name", {}).get("label", "")
            artist = entry.get("im:artist", {}).get("label", "")
            genre = entry.get("category", {}).get("attributes", {}).get("label", "")
            if SEASONAL.search(name) or is_junk_title(name) or not is_cis(name, artist, genre):
                continue
            track_id = entry.get("id", {}).get("attributes", {}).get("im:id", "")
            images = entry.get("im:image", [])
            cover = upscale(images[-1].get("label", "")) if images else ""
            link = ""
            raw_link = entry.get("link", {})
            if isinstance(raw_link, dict):
                link = raw_link.get("attributes", {}).get("href", "")
            album = ""
            item = pool.setdefault(track_id, {
                "name": name,
                "sub": artist,
                "photo": cover,
                "source": "itunes",
                "sourceId": track_id,
                "genre": genre,
                "artist": artist,
                "released": released,
                "release": released,
                "kind": "track",
                "score": 0.0,
                "meta": {"artists": [artist], "features": [], "producers": [], "album": album, "cover": cover, "url": link},
            })
            item["score"] += 100.0 / (pos + 4)
    return sorted(pool.values(), key=lambda x: x["score"], reverse=True)


def find_artist_id(name):
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": name, "entity": "musicArtist", "limit": 5, "country": "ru"}
    )
    try:
        rows = get(url).get("results", [])
    except Exception:
        return None
    for row in rows:
        if row.get("artistName", "").lower() == name.lower():
            return row.get("artistId")
    return rows[0].get("artistId") if rows else None


def artist_albums(artist_id):
    url = f"https://itunes.apple.com/lookup?id={artist_id}&entity=album&limit=50&country=ru"
    try:
        rows = get(url).get("results", [])[1:]
    except Exception:
        return []
    albums = []
    for row in rows:
        if row.get("collectionType") != "Album":
            continue
        albums.append({
            "name": row.get("collectionName", ""),
            "artist": row.get("artistName", ""),
            "released": (row.get("releaseDate") or "")[:10],
            "photo": upscale(row.get("artworkUrl100", "")),
            "sourceId": str(row.get("collectionId", "")),
            "collectionType": row.get("collectionType"),
            "trackCount": row.get("trackCount"),
        })
    albums.sort(key=lambda x: x["released"], reverse=True)
    return albums


def build_albums(tracks):
    seen_artists = []
    for item in tracks:
        artist = item["artist"]
        if artist not in seen_artists:
            seen_artists.append(artist)
        if len(seen_artists) >= 22:
            break
    try:
        for row in json.load(open(ARTISTS, encoding="utf-8")):
            if row.get("role") == "artist" and row["name"] not in seen_artists:
                seen_artists.append(row["name"])
    except Exception:
        pass
    albums = []
    seen_ids = set()
    for artist in seen_artists:
        artist_id = find_artist_id(artist)
        if not artist_id:
            continue
        for album in artist_albums(artist_id):
            if not (SEASON_START <= album["released"] <= SEASON_END):
                continue
            if re.search(r"-( Single| EP)$", album["name"], re.I) or SEASONAL.search(album["name"]):
                continue
            if not is_album_eligible(album["name"], album.get("collectionType"), album.get("trackCount")):
                continue
            if album["sourceId"] in seen_ids:
                continue
            seen_ids.add(album["sourceId"])
            albums.append({
                "name": album["name"],
                "sub": album["artist"],
                "photo": album["photo"],
                "source": "itunes",
                "sourceId": album["sourceId"],
                "meta": {"artists": [album["artist"]], "features": [], "producers": [], "album": album["name"], "cover": album["photo"]},
                "released": album["released"],
                "release": album["released"],
                "kind": "album",
                "albumType": "album",
                "trackCount": album.get("trackCount"),
            })
            break
    return albums[:20]


def build_breakout(tracks):
    seen = []
    result = []
    for item in tracks:
        artist = item["artist"]
        if artist in seen:
            continue
        seen.append(artist)
        if len(seen) > 28:
            break
        artist_id = find_artist_id(artist)
        if not artist_id:
            continue
        albums = [a for a in artist_albums(artist_id) if a["released"]]
        if not albums:
            continue
        earliest = min(a["released"] for a in albums)
        if earliest >= "2025-01-01":
            cover = deezer_artist_photo(artist) or next((a["photo"] for a in albums if a["photo"]), item["photo"])
            result.append({
                "name": artist,
                "sub": f"дебют {earliest[:4]}",
                "kind": "artist",
                "release": earliest,
                "photo": cover,
                "source": "itunes",
                "sourceId": str(artist_id),
                "earliest": earliest,
                "meta": {"artists": [artist], "features": [], "producers": [], "album": "", "cover": cover},
            })
    result.sort(key=lambda x: x["earliest"], reverse=True)
    return result[:16]


def build_hype(tracks):
    marker = re.compile(r"remix|slowed|2\.0|feat|phonk|мем|хайп|бас|bass|club", re.I)
    genres = ("поп", "танцевальн", "dance", "электроник", "electronic")
    taken = {item["sourceId"] for item in tracks[:10]}
    out = []
    for item in tracks:
        g = item["genre"].lower()
        if not is_strict_2026_release(item) or is_junk_title(item["name"]):
            continue
        if marker.search(item["name"]) or (any(word in g for word in genres) and item["sourceId"] not in taken):
            out.append(item)
    return out[:18]


STREAMER_TRACKS = [
    ("Влад Раговский", "Кондиции (Слэй Кинг)"),
    ("Влад Раговский", "Кентавр"),
    ("МЕЛСТРОЙ", "Game"),
    ("5opka", "Русский Канье"),
    ("5opka", "Завоз"),
    ("T2x2", "Не Фурри"),
    ("Егорик", "Оушен"),
]
UNDERGROUND = ["Tewiq", "madk1d", "Овсянкин", "ЗАМАЙ", "Полка", "Кишлак", "Слава КПСС", "LIL KRYSTALLL"]
OLDSCHOOL = ["Каспийский Груз", "Кровосток", "АК-47", "CENTR", "Триада", "Смоки Мо", "Каста", "Типси Тип", "Рем Дигга", "Хамиль", "Murovei", "Децл", "Крип-А-Крип", "Гуф"]
FAVORITE_ARTISTS = ["Скриптонит", "Oxxxymiron", "Хаски", "Miyagi & Andy Panda", "MACAN", "Big Baby Tape", "Kizaru", "FACE", "ЛСП", "Платина", "Баста", "Элджей", "Zivert", "INSTASAMKA", "Пошлая Молли", "GONE.Fludd", "Boulevard Depo", "Xcho"]
POPULAR = {"macan", "miyagi", "скриптонит", "oxxxymiron", "баста", "хаски", "лсп", "face", "kizaru", "big baby tape", "платина", "инстасамка", "пошлая молли", "shortparis", "молчат дома", "zivert", "anna asti"}


def deezer_artist_photo(name):
    url = "https://api.deezer.com/search/artist?" + urllib.parse.urlencode({"q": name, "limit": 5})
    try:
        rows = get(url).get("data", [])
    except Exception:
        return ""
    for row in rows:
        if (row.get("name") or "").lower() == name.lower():
            pic = row.get("picture_xl") or row.get("picture_big") or ""
            if "/artist//" in pic or not pic:
                return ""
            return pic
    return ""


def deezer_track(artist, title):
    url = "https://api.deezer.com/search?" + urllib.parse.urlencode({"q": f"{artist} {title}", "limit": 10})
    try:
        rows = get(url).get("data", [])
    except Exception:
        return None
    for row in rows:
        if (row.get("title") or "").lower() != title.lower():
            continue
        album = row.get("album") or {}
        album_id = album.get("id")
        cover = album.get("cover_xl") or ""
        released = ""
        if album_id:
            try:
                detail = get(f"https://api.deezer.com/album/{album_id}")
                released = detail.get("release_date", "")
                cover = cover or detail.get("cover_xl", "")
            except Exception:
                pass
        if not released.startswith("2026"):
            continue
        if is_junk_title(title):
            continue
        return {
            "name": title,
            "sub": f"{artist} · 2026",
            "photo": cover,
            "source": "deezer",
            "sourceId": str(row.get("id", "")),
            "release": released,
            "kind": "track",
            "meta": {"artists": [artist], "features": [], "producers": [], "album": album.get("title", ""), "cover": cover, "released": released},
        }
    return None


def itunes_track(artist, title):
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": f"{artist} {title}", "entity": "song", "limit": 10, "country": "ru"}
    )
    try:
        rows = get(url).get("results", [])
    except Exception:
        return None
    for row in rows:
        if (row.get("trackName") or "").lower() != title.lower():
            continue
        released = (row.get("releaseDate") or "")[:10]
        if not released.startswith("2026"):
            continue
        artist_hit = row.get("artistName") or ""
        if artist.lower() not in artist_hit.lower() and artist_hit.lower() not in artist.lower():
            continue
        if is_junk_title(row.get("trackName") or ""):
            continue
        cover = upscale(row.get("artworkUrl100", ""))
        return {
            "name": row.get("trackName"),
            "sub": f"{artist} · 2026",
            "photo": cover,
            "source": "itunes",
            "sourceId": str(row.get("trackId", "")),
            "release": released,
            "kind": "track",
            "meta": {"artists": [row.get("artistName", artist)], "features": [], "producers": [], "album": row.get("collectionName", ""), "cover": cover, "released": released},
        }
    return None


def has_2026_release(artist):
    try:
        search = get("https://itunes.apple.com/search?" + urllib.parse.urlencode(
            {"term": artist, "entity": "musicArtist", "limit": 5, "country": "ru"}
        )).get("results", [])
    except Exception:
        return False
    for row in search:
        if (row.get("artistName") or "").lower() != artist.lower():
            continue
        try:
            songs = get(f"https://itunes.apple.com/lookup?id={row['artistId']}&entity=song&limit=200&country=ru").get("results", [])
        except Exception:
            return False
        return any((s.get("releaseDate") or "").startswith("2026") for s in songs if s.get("wrapperType") == "track")
    return False


def artist_card(query, sub=None, strict=False):
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": query, "entity": "musicArtist", "limit": 5, "country": "ru"}
    )
    try:
        rows = get(url).get("results", [])
    except Exception:
        return None
    pick = None
    for row in rows:
        name = (row.get("artistName") or "").lower()
        if name == query.lower():
            pick = row
            break
    if not pick and not strict and rows:
        pick = rows[0]
    if not pick:
        return None
    aid = pick.get("artistId")
    photo = deezer_artist_photo(query)
    if not photo:
        try:
            data = get(f"https://itunes.apple.com/lookup?id={aid}&entity=album&limit=5&country=ru")
            for row in data.get("results", [])[1:]:
                if row.get("artworkUrl100"):
                    photo = upscale(row["artworkUrl100"])
                    break
        except Exception:
            photo = ""
    genre = pick.get("primaryGenreName") or "Хип-хоп"
    return {
        "name": query,
        "sub": sub or f"RU · {genre}",
        "photo": photo,
        "source": "itunes",
        "sourceId": str(aid),
        "kind": "artist",
        "meta": {"artists": [query], "features": [], "producers": [], "album": "", "cover": photo},
    }


def build_curated(names, sub, exclude=None, require_2026=False):
    out = []
    seen = set()
    for name in names:
        if exclude and name.lower() in exclude:
            continue
        if require_2026 and name != "Tewiq" and not has_2026_release(name):
            continue
        card = artist_card(name, sub=sub, strict=True)
        if not card or card["sourceId"] in seen:
            continue
        seen.add(card["sourceId"])
        out.append(card)
    return out


def build_streamer_tracks():
    out = []
    for artist, title in STREAMER_TRACKS:
        item = itunes_track(artist, title) or deezer_track(artist, title)
        if item and is_strict_2026_release(item) and not is_junk_title(item["name"]):
            out.append(item)
    return out


def build_favorite():
    out = []
    seen = set()
    for artist in FAVORITE_ARTISTS:
        url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
            {"term": artist, "entity": "song", "limit": 5, "country": "ru"}
        )
        try:
            rows = get(url).get("results", [])
        except Exception:
            continue
        for row in rows:
            if row.get("wrapperType") != "track" or row.get("kind") != "song":
                continue
            if artist.lower() not in (row.get("artistName") or "").lower():
                continue
            if is_junk_title(row.get("trackName") or ""):
                continue
            release = (row.get("releaseDate") or "")[:10]
            parsed_year = parse_iso_date(release)
            if not parsed_year or parsed_year.year == 2026:
                continue
            tid = str(row.get("trackId", ""))
            if tid in seen:
                continue
            seen.add(tid)
            cover = upscale(row.get("artworkUrl100", ""))
            out.append({
                "name": row.get("trackName"),
                "sub": f"{row.get('artistName', artist)} · {row.get('collectionName', '')}".strip(" ·"),
                "photo": cover,
                "source": "itunes",
                "sourceId": tid,
                "release": release,
                "kind": "track",
                "meta": {"artists": [row.get("artistName", artist)], "features": [], "producers": [], "album": row.get("collectionName", ""), "cover": cover, "released": release},
            })
            break
    return out


def build_favorite_album():
    out = []
    seen = set()
    for artist in FAVORITE_ARTISTS:
        url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
            {"term": artist, "entity": "album", "limit": 10, "country": "ru"}
        )
        try:
            rows = get(url).get("results", [])
        except Exception:
            continue
        for row in rows:
            if row.get("collectionType") != "Album":
                continue
            title = row.get("collectionName") or ""
            if is_junk_title(title):
                continue
            release = (row.get("releaseDate") or "")[:10]
            parsed_year = parse_iso_date(release)
            if not parsed_year or parsed_year.year == 2026:
                continue
            if artist.lower() not in (row.get("artistName") or "").lower():
                continue
            cid = str(row.get("collectionId", ""))
            if cid in seen:
                continue
            seen.add(cid)
            cover = upscale(row.get("artworkUrl100", ""))
            out.append({
                "name": title,
                "sub": row.get("artistName", artist),
                "photo": cover,
                "source": "itunes",
                "sourceId": cid,
                "release": release,
                "kind": "album",
                "albumType": "album",
                "trackCount": row.get("trackCount"),
                "meta": {"artists": [row.get("artistName", artist)], "features": [], "producers": [], "album": title, "cover": cover, "released": release},
            })
            break
    return out


def build_producers():
    try:
        rows = json.load(open(ARTISTS, encoding="utf-8"))
    except Exception:
        return []
    out = []
    for row in rows:
        if row.get("role") != "producer":
            continue
        photo = deezer_artist_photo(row["name"]) or row.get("photo", "")
        out.append({
            "name": row["name"],
            "sub": f"{row.get('country', 'СНГ')} · {row.get('genre', 'production')}",
            "kind": "artist",
            "photo": photo,
            "source": "itunes",
            "sourceId": row["name"],
            "meta": {"artists": [row["name"]], "features": [], "producers": [row["name"]], "album": "", "cover": photo},
        })
    return out


VALIDATION_FIELDS = ("release", "kind", "albumType", "trackCount")


def clean(item):
    out = {k: item[k] for k in ("name", "sub", "photo", "source", "sourceId", "meta")}
    for key in VALIDATION_FIELDS:
        if item.get(key) not in (None, ""):
            out[key] = item[key]
    return out


def main():
    tracks = [t for t in collect_chart() if is_strict_2026_release(t) and not is_junk_title(t["name"])]
    albums = [a for a in build_albums(tracks) if is_strict_2026_release(a) and is_album_eligible(a["name"], a.get("albumType"), a.get("trackCount"))]
    breakout = build_breakout(tracks)
    hype = build_hype(tracks)
    producers = build_producers()
    streamer = build_streamer_tracks()
    underground = build_curated(UNDERGROUND, "RU · андеграунд", exclude=POPULAR, require_2026=True)
    oldschool = build_curated(OLDSCHOOL, "RU · олдскул")
    favorite = build_favorite()
    favorite_album = build_favorite_album()
    data = {
        "season": 1,
        "year": SEASON_START[:4],
        "updated": SEASON_END,
        "nominations": {
            "album": [clean(x) for x in albums],
            "track": [clean(x) for x in tracks[:24]],
            "beat": producers,
            "producer": producers,
            "breakout": [clean(x) for x in breakout],
            "hype": [clean(x) for x in hype],
            "streamer": [clean(x) for x in streamer],
            "underground": [clean(x) for x in underground],
            "oldschool": [clean(x) for x in oldschool],
            "favorite": [clean(x) for x in favorite],
            "favorite_album": [clean(x) for x in favorite_album],
        },
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
    print({k: len(v) for k, v in data["nominations"].items()})


if __name__ == "__main__":
    sys.exit(main())
