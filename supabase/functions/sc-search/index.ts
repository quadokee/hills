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
  const clientId = Deno.env.get("SOUNDCLOUD_CLIENT_ID") || "";
  if (!clientId) return json({ error: "SOUNDCLOUD_CLIENT_ID is not set" }, 500);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  if (!q) return json({ error: "q is required" }, 400);
  const limit = Math.min(20, Math.max(5, Number(url.searchParams.get("limit") || 12)));
  const target = `https://api-v2.soundcloud.com/search?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(clientId)}&limit=${limit}`;
  try {
    const res = await fetch(target, { headers: { "User-Agent": "HillsAwards/1.0" } });
    if (!res.ok) return json({ error: `soundcloud ${res.status}` }, 502);
    const data = await res.json();
    const collection = (data.collection || []).map((item: Record<string, unknown>) => {
      if (item.kind === "user") {
        return {
          kind: "user",
          id: item.id,
          username: item.username,
          avatar_url: item.avatar_url,
          permalink_url: item.permalink_url,
          followers_count: item.followers_count || 0,
        };
      }
      const user = (item.user || {}) as Record<string, unknown>;
      return {
        kind: "track",
        id: item.id,
        title: item.title,
        artwork_url: item.artwork_url,
        permalink_url: item.permalink_url,
        release_date: item.release_date || item.display_date || "",
        user: {
          id: user.id,
          username: user.username,
          avatar_url: user.avatar_url,
          followers_count: user.followers_count || 0,
        },
      };
    });
    return json({ collection });
  } catch (error) {
    return json({ error: "soundcloud unavailable" }, 502);
  }
});
