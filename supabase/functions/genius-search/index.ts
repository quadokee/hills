const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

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
  genius.searchParams.set("per_page", "10");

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
    }
    return json({ hits: items });
  }

  if (type === "album") {
    return json({ hits: [] });
  }

  const seen = new Set<number>();
  const items = [];
  for (const hit of hits) {
    if (hit?.type !== "song") continue;
    const r = hit.result;
    if (!r?.id || seen.has(r.id)) continue;
    seen.add(r.id);
    items.push({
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
  }
  return json({ hits: items });
});
