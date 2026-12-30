import json
import re
import sys
import time
import urllib.parse
import urllib.request
import os
from difflib import SequenceMatcher

ROOT = __file__.rsplit("/tools/", 1)[0]
MD = ROOT + "/artists.md"
NOMINEES = ROOT + "/data/nominees.json"
OUT = ROOT + "/data/lineup.json"

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122 Safari/537.36"}
BAD = re.compile(r"\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b", re.I)
DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})")
ORDER = ["album", "track", "favorite", "favorite_album", "producer", "breakout", "hype", "streamer", "underground"]
ARTIST_NOMS = {"producer", "breakout", "underground"}
STRICT_2026 = {"album", "track", "hype", "streamer"}
OTHER_YEAR = {"favorite", "favorite_album"}
album_cache = {}


def get_json(url, timeout=15):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.loads(res.read().decode())


def parse_year(value):
    if not isinstance(value, str):
        return None
    match = DATE_RE.match(value.strip())
    if not match:
        return None
    return int(match.group(1))


def norm(text):
    return re.sub(r"[^a-zа-яё0-9]+", "", (text or "").lower())


def upscale(url):
    return (url or "").replace("100x100bb", "600x600bb").replace("170x170bb", "600x600bb")


def split_parts(line):
    parts = [p.strip() for p in re.split(r"\s+[-–—]\s+", line) if p.strip()]
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])


SPLIT = re.compile(r"\s*(?:&|×|,|/|\bfeat\.?\b|\bft\.?\b|\bprod\.?\b|\bx\b)\s*", re.I)


def tokens(text):
    out = []
    for chunk in SPLIT.split(text or ""):
        for word in chunk.split():
            n = norm(word)
            if len(n) >= 3 or (len(n) >= 2 and word.isdigit()):
                out.append(n)
        whole = norm(chunk)
        if len(whole) >= 4 and whole not in out:
            out.append(whole)
    return out


def fuzzy_in(part, target):
    if not part or not target:
        return False
    if len(part) <= 3:
        return part == target if not target.isdigit() else part in target
    if part in target:
        return True
    if len(target) <= 60 and SequenceMatcher(None, part, target).ratio() >= 0.82:
        return True
    return any(SequenceMatcher(None, part, target[i:i + len(part) + 2]).ratio() >= 0.86 for i in range(0, max(1, len(target) - len(part) + 1)))


def text_has(part_text, target_text):
    nt = norm(target_text)
    if not nt:
        return False
    return any(fuzzy_in(tok, nt) for tok in tokens(part_text))


def pair_matches(a, b, title, artist):
    if not title:
        return False
    if not b:
        return text_has(a, title) or text_has(a, artist)
    return (text_has(a, title) and (text_has(b, artist) or text_has(b, title))) or (
        text_has(b, title) and (text_has(a, artist) or text_has(a, title))
    )


def release_ok(nom, release):
    year = parse_year(release)
    if nom in STRICT_2026:
        return year == 2026
    if nom in OTHER_YEAR:
        return year is not None and year != 2026
    return True


def deezer_album_detail(album_id):
    if album_id in album_cache:
        return album_cache[album_id]
    try:
        data = get_json(f"https://api.deezer.com/album/{album_id}")
    except Exception:
        data = {}
    album_cache[album_id] = data
    return data


def deezer_album(name, genre=""):
    url = "https://api.deezer.com/search/artist?" + urllib.parse.urlencode({"q": name, "limit": 5})
    try:
        rows = get_json(url).get("data", [])
    except Exception:
        return None
    pick = None
    for row in rows:
        if (row.get("name") or "").lower() == name.lower():
            pick = row
            break
    if not pick and rows:
        pick = rows[0]
    if not pick:
        return None
    pic = pick.get("picture_xl") or pick.get("picture_big") or ""
    if "/artist//" in pic:
        pic = ""
    return {"id": str(pick.get("id")), "name": pick.get("name"), "photo": pic, "genre": genre}


def itunes_artist(name):
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": name, "entity": "musicArtist", "limit": 5, "country": "ru"}
    )
    try:
        rows = get_json(url).get("results", [])
    except Exception:
        return None
    pick = None
    for row in rows:
        if (row.get("artistName") or "").lower() == name.lower():
            pick = row
            break
    if not pick and rows:
        pick = rows[0]
    if not pick:
        return None
    photo = ""
    try:
        albums = get_json(f"https://itunes.apple.com/lookup?id={pick['artistId']}&entity=album&limit=1&country=ru").get("results", [])
        if len(albums) > 1 and albums[1].get("artworkUrl100"):
            photo = upscale(albums[1]["artworkUrl100"])
    except Exception:
        photo = ""
    return {"id": str(pick["artistId"]), "name": pick.get("artistName"), "genre": pick.get("primaryGenreName") or "", "photo": photo}


def resolve_track(nom, line):
    a, b = split_parts(line)
    terms = [f"{a} {b}".strip(), f"{b} {a}".strip() if b else "", b, a, line]
    seen_terms = []
    for term in terms:
        if term and term not in seen_terms:
            seen_terms.append(term)
    for term in seen_terms:
        try:
            rows = get_json("https://api.deezer.com/search?" + urllib.parse.urlencode({"q": term, "limit": 10})).get("data", [])
        except Exception:
            rows = []
        for row in rows:
            title = row.get("title") or ""
            artist = ((row.get("artist") or {}).get("name")) or ""
            if BAD.search(title) or not pair_matches(a, b, title, artist):
                continue
            album = row.get("album") or {}
            detail = deezer_album_detail(album.get("id")) if album.get("id") else {}
            release = (detail.get("release_date") or "")[:10]
            if not release_ok(nom, release):
                continue
            cover = detail.get("cover_xl") or album.get("cover_xl") or ""
            return {
                "name": title,
                "sub": artist,
                "photo": cover,
                "source": "deezer",
                "sourceId": str(row.get("id")),
                "release": release,
                "kind": "track",
                "meta": {"artists": [artist], "features": [], "producers": [], "album": album.get("title", ""), "cover": cover},
            }
        time.sleep(0.2)
    return None


def resolve_album(nom, line):
    a, b = split_parts(line)
    terms = [f"{a} {b}".strip(), f"{b} {a}".strip() if b else "", a, b]
    seen_terms = []
    for term in terms:
        if term and term not in seen_terms:
            seen_terms.append(term)
    for term in seen_terms:
        try:
            rows = get_json("https://api.deezer.com/search/album?" + urllib.parse.urlencode({"q": term, "limit": 10})).get("data", [])
        except Exception:
            rows = []
        for row in rows:
            title = row.get("title") or ""
            artist = ((row.get("artist") or {}).get("name")) or ""
            if BAD.search(title) or not pair_matches(a, b, title, artist):
                continue
            detail = deezer_album_detail(row.get("id"))
            release = (detail.get("release_date") or "")[:10]
            record_type = (detail.get("record_type") or row.get("record_type") or "").lower()
            tracks_count = detail.get("nb_tracks")
            if record_type and record_type != "album":
                continue
            if nom == "album" and isinstance(tracks_count, int) and tracks_count < 6:
                continue
            if not release_ok(nom, release):
                continue
            cover = detail.get("cover_xl") or row.get("cover_xl") or ""
            item = {
                "name": title,
                "sub": artist,
                "photo": cover,
                "source": "deezer",
                "sourceId": str(row.get("id")),
                "release": release,
                "kind": "album",
                "albumType": "album",
                "meta": {"artists": [artist], "features": [], "producers": [], "album": title, "cover": cover},
            }
            if isinstance(tracks_count, int):
                item["trackCount"] = tracks_count
            return item
        time.sleep(0.2)
    return None


def resolve_release(nom, line):
    hit = resolve_track(nom, line) if nom not in ("album", "favorite_album") else None
    if hit:
        return hit
    return resolve_album(nom, line)


GENIUS_RE = re.compile(r"https://images\.genius\.com/[a-f0-9]+\.[a-z0-9]+")
genius_cache = {}


def genius_avatar(name):
    if name in genius_cache:
        return genius_cache[name]
    url = "https://genius.com/artists/" + urllib.parse.quote(name)
    proxy = os.environ.get("HILLS_PROXY", "").strip()
    handlers = [urllib.request.ProxyHandler({"http": proxy, "https": proxy})] if proxy else []
    opener = urllib.request.build_opener(*handlers)
    req = urllib.request.Request(url, headers=UA)
    photo = ""
    try:
        html = opener.open(req, timeout=8).read().decode("utf-8", "ignore")
        match = re.search(r'property="og:image"\s+content="(https://images\.genius\.com/[^"]+)"', html)
        if not match:
            match = re.search(r'content="(https://images\.genius\.com/[^"]+)"\s+property="og:image"', html)
        candidate = match.group(1) if match else ""
        if candidate:
            try:
                check = opener.open(urllib.request.Request(candidate, headers=UA), timeout=8)
                if check.status == 200 and "image" in (check.headers.get("Content-Type") or ""):
                    photo = candidate
            except Exception:
                photo = ""
    except Exception:
        photo = ""
    genius_cache[name] = photo
    return photo


def soundcloud_profile(name):
    slug = re.sub(r"\s+", "", name.lower())
    if not re.match(r"^[a-z0-9_.-]+$", slug):
        return None
    url = "https://soundcloud.com/oembed?" + urllib.parse.urlencode({"format": "json", "url": f"https://soundcloud.com/{slug}"})
    try:
        data = get_json(url, timeout=12)
    except Exception:
        return None
    thumb = data.get("thumbnail_url") or ""
    if "fb_placeholder" in thumb:
        thumb = ""
    if not data.get("title") and not thumb:
        return None
    return {"slug": slug, "photo": thumb, "title": data.get("title") or slug}


def resolve_artist(line):
    name = line.split(" - ")[0].strip()
    gen = genius_avatar(name)
    dz = deezer_album(name)
    it = itunes_artist(name)
    sc = soundcloud_profile(name)
    photo = gen or (dz and dz.get("photo")) or (it and it.get("photo")) or (sc and sc.get("photo")) or ""
    source = "genius" if gen else "deezer" if (dz and dz.get("photo")) else "itunes" if (it and it.get("photo")) else "soundcloud" if sc else "deezer"
    label = "Genius" if source == "genius" else "SoundCloud" if source == "soundcloud" else "RU"
    return {
        "name": name,
        "sub": label,
        "photo": photo,
        "source": source,
        "sourceId": str((dz and dz.get("id")) or (it and it.get("id")) or (sc and sc.get("slug")) or name),
        "kind": "artist",
        "meta": {"artists": [name], "features": [], "producers": [], "album": "", "cover": photo},
    }


def load_md():
    raw = open(MD, encoding="utf-8").read()
    sections = {}
    cur = None
    for line in raw.splitlines():
        head = re.match(r"^##\s+([a-z_]+)", line)
        if head:
            cur = head.group(1).lower()
            sections.setdefault(cur, [])
            continue
        if cur is None:
            continue
        item = re.match(r"^\s*-\s+(.+)$", line)
        if item and item.group(1).strip():
            sections[cur].append(item.group(1).strip())
    return sections


def pool_lookup(nom, line):
    try:
        data = json.load(open(NOMINEES, encoding="utf-8"))
    except Exception:
        return None
    pool = data.get("nominations", {})
    items = pool.get(nom, [])
    a, b = split_parts(line)
    for item in items:
        title = item.get("name") or ""
        artist = item.get("sub") or ""
        if nom in ("album", "favorite_album") and item.get("kind") != "album":
            continue
        if nom in ("track", "favorite", "hype", "streamer") and item.get("kind") == "artist":
            continue
        if not pair_matches(a, b, title, artist):
            continue
        if not release_ok(nom, item.get("release") or ""):
            continue
        if BAD.search(title):
            continue
        if nom == "album" and isinstance(item.get("trackCount"), int) and item["trackCount"] < 6:
            continue
        return item
    return None


def main():
    sections = load_md()
    lineups = {}
    dropped = {}
    for nom in ORDER:
        out = []
        seen = set()
        for line in sections.get(nom, []):
            if nom in ARTIST_NOMS:
                item = resolve_artist(line)
            else:
                item = pool_lookup(nom, line) or resolve_release(nom, line)
            if not item:
                dropped[nom] = dropped.get(nom, 0) + 1
                continue
            if nom not in ARTIST_NOMS and "(" not in line:
                stripped = re.sub(r"\s*\([^)]*\)\s*$", "", item.get("name") or "").strip()
                if stripped:
                    item["name"] = stripped
            key = norm(item.get("name"))
            if not key or key in seen:
                dropped[nom] = dropped.get(nom, 0) + 1
                continue
            seen.add(key)
            out.append({k: item[k] for k in ("name", "sub", "photo", "source", "sourceId", "release", "kind", "albumType", "trackCount", "meta") if item.get(k) not in (None, "")})
            if len(out) >= 5:
                break
        lineups[nom] = out
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"lineups": lineups, "dropped": dropped}, fh, ensure_ascii=False, indent=2)
    print({k: len(v) for k, v in lineups.items()})
    print("dropped:", dropped)


if __name__ == "__main__":
    sys.exit(main())
