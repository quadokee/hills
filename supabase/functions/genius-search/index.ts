const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const badTitle = /\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b/i;
const dateRe = /^(\d{4})-(\d{2})-(\d{2})/;

const parseIsoDate = (value: unknown) => {
  if (typeof value !== "string") return null;
  const match = value.trim().match(dateRe);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
};

const isStrict2026Release = (item: Record<string, unknown>) => {
  const raw = (item.release || item.releaseDate || item.release_date) as string | undefined;
  const parsed = parseIsoDate(raw);
  return Boolean(parsed && parsed.year === 2026);
};

const isJunkTitle = (title: string) => badTitle.test(title || "");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const verifySongRelease = async (title: string, artist: string) => {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${artist}`)}&entity=song&limit=8&country=ru`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const row = (data.results || []).find((item: Record<string, unknown>) => {
      const name = String(item.trackName || "");
      if (item.wrapperType !== "track" || item.kind !== "song") return false;
      if (name.toLowerCase() !== title.toLowerCase()) return false;
      if (isJunkTitle(name)) return false;
      return isStrict2026Release({ releaseDate: item.releaseDate as string });
    });
    if (!row) return null;
    return String(row.releaseDate || "").slice(0, 10);
  } catch (error) {
    return null;
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const token = Deno.env.get("GENIUS_TOKEN");
  if (!token) return json({ error: "GENIUS_TOKEN is not set" }, 500);

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  const type = (url.searchParams.get("type") || "song").toLowerCase();
  if (!q) return json({ error: "q is required" }, 400);
  if (!["song", "artist", "album"].includes(type)) return json({ error: "unsupported type" }, 400);

  const genius = new URL("https://api.genius.com/search");
  genius.searchParams.set("q", q);
  genius.searchParams.set("per_page", "15");

  const res = await fetch(genius, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "HillsAwards/1.0" },
  });
  if (!res.ok) return json({ error: `genius ${res.status}` }, 502);
  const data = await res.json();
  const hits = data?.response?.hits || [];

  if (type === "artist") {
    const seen = new Set<number>();
    const items = [];
    for (const hit of hits) {
      const r = hit?.result || {};
      const artist = hit?.type === "artist" ? r : r.primary_artist;
      if (!artist?.id || seen.has(artist.id)) continue;
      if (isJunkTitle(artist.name || "")) continue;
      seen.add(artist.id);
      items.push({
        id: String(artist.id),
        type: "artist",
        title: artist.name,
        artists: [artist.name],
        artist: artist.name,
        album: "",
        cover: artist.image_url || "",
        url: artist.url || "",
        producers: [],
        features: [],
      });
      if (items.length >= 10) break;
    }
    return json({ hits: items });
  }

  if (type === "album") {
    return json({ hits: [] });
  }

  const seen = new Set<number>();
  const candidates = [];
  for (const hit of hits) {
    if (hit?.type !== "song") continue;
    const r = hit.result;
    if (!r?.id || seen.has(r.id)) continue;
    if (!r.title || isJunkTitle(r.title)) continue;
    seen.add(r.id);
    candidates.push({
      id: String(r.id),
      type: "song",
      title: r.title,
      artists: [r.primary_artist?.name].filter(Boolean),
      artist: r.primary_artist?.name || "",
      album: "",
      cover: r.song_art_image_url || r.header_image_url || "",
      url: r.url || "",
      producers: [],
      features: (r.featured_artists || []).map((a: { name: string }) => a.name),
    });
    if (candidates.length >= 12) break;
  }

  const verified = await Promise.all(
    candidates.map(async (item) => {
      const release = await verifySongRelease(item.title, item.artist);
      if (!release) return null;
      return { ...item, release };
    })
  );
  return json({ hits: verified.filter(Boolean) });
});
