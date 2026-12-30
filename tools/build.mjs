import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const dist = join(root, "dist");
const files = [
  "index.html",
  "vote.html",
  "support.html",
  "thanks.html",
  "404.html",
  "styles.css",
  "app.js",
  "vote.js",
  "captcha.js",
  "config.js",
];
const dirs = ["assets", "data"];
const scripts = ["app.js", "vote.js", "captcha.js", "config.js"];
const jsons = ["data/nominees.json", "data/artists.json"];
const nomOrder = ["album", "track", "favorite", "favorite_album", "producer", "breakout", "hype", "streamer", "underground"];
const maxPerNom = 5;
const releaseNoms = new Set(["album", "track", "hype", "streamer"]);
const otherYearNoms = new Set(["favorite", "favorite_album"]);
const badTitle = /\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b/i;
const dateRe = /^(\d{4})-(\d{2})-(\d{2})/;

const parseIsoDate = (value) => {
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

const isStrict2026Release = (item) => {
  const raw = item.release || item.releaseDate || item.release_date;
  const parsed = parseIsoDate(raw);
  return Boolean(parsed && parsed.year === 2026);
};

const isOtherYearRelease = (item) => {
  const raw = item.release || item.releaseDate || item.release_date;
  const parsed = parseIsoDate(raw);
  return Boolean(parsed && parsed.year !== 2026);
};

const isJunkTitle = (title) => badTitle.test(title || "");

const passesNomination = (nom, item) => {
  if (isJunkTitle(item.name)) return false;
  if (nom === "album") {
    if ((item.albumType || item.collectionType || "album").toLowerCase() !== "album") return false;
    if (typeof item.trackCount === "number" && item.trackCount < 6) return false;
    return isStrict2026Release(item);
  }
  if (nom === "favorite_album") {
    if ((item.albumType || item.collectionType || "album").toLowerCase() !== "album") return false;
    return isOtherYearRelease(item);
  }
  if (nom === "favorite") return isOtherYearRelease(item);
  if (releaseNoms.has(nom)) return isStrict2026Release(item);
  return true;
};

const parseArtists = () => {
  const mdPath = join(root, "artists.md");
  if (!existsSync(mdPath)) return null;
  const raw = readFileSync(mdPath, "utf8");
  const sections = {};
  let currentKey = null;
  for (const line of raw.split(/\r?\n/)) {
    const head = line.match(/^##\s+([a-z]+)/i);
    if (head) {
      currentKey = head[1].toLowerCase();
      sections[currentKey] = sections[currentKey] || [];
      continue;
    }
    if (!currentKey) continue;
    const item = line.match(/^\s*-\s+(.+)$/);
    if (!item) continue;
    const parts = item[1].split("|").map((part) => part.trim());
    if (!parts[0]) continue;
    if (sections[currentKey].length >= maxPerNom) continue;
    sections[currentKey].push({
      name: parts[0],
      sub: parts[1] || "",
      photo: parts[2] || "",
      release: parts[3] || "",
      kind: parts[4] || "",
      albumType: parts[5] || "",
    });
  }
  return sections;
};

const buildFeatured = () => {
  const lineupPath = join(root, "data/lineup.json");
  if (existsSync(lineupPath)) {
    const data = JSON.parse(readFileSync(lineupPath, "utf8"));
    const source = data.lineups || {};
    const out = { lineups: {}, dropped: 0 };
    for (const key of nomOrder) {
      const entries = (source[key] || []).map((item) => ({
        name: item.name,
        sub: item.sub || "",
        photo: item.photo || "",
        source: item.source || "itunes",
        sourceId: item.sourceId || item.name,
        release: item.release || "",
        kind: item.kind || "",
        albumType: item.albumType || "",
        collectionType: item.collectionType || item.albumType || "",
        trackCount: item.trackCount,
      })).filter((entry) => {
        if (passesNomination(key, entry)) return true;
        out.dropped += 1;
        return false;
      }).slice(0, maxPerNom);
      out.lineups[key] = entries;
    }
    if (out.dropped) console.log(`lineup.json: dropped ${out.dropped} invalid entries`);
    writeFileSync(join(root, "data/featured.json"), JSON.stringify({ lineups: out.lineups }, null, 2));
    return;
  }
  const parsed = parseArtists();
  if (!parsed) return;
  const nominees = JSON.parse(readFileSync(join(root, "data/nominees.json"), "utf8"));
  const pool = nominees.nominations || {};
  const find = (key, name) => {
    const lists = [pool[key] || [], ...Object.values(pool)];
    for (const list of lists) {
      const hit = list.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };
  const out = { lineups: {}, dropped: 0 };
  for (const key of nomOrder) {
    const entries = (parsed[key] || []).slice(0, maxPerNom).map((entry) => {
      const hit = find(key, entry.name);
      return {
        name: hit ? hit.name : entry.name,
        sub: entry.sub || (hit ? hit.sub : ""),
        photo: entry.photo || (hit ? hit.photo : ""),
        source: hit ? hit.source : "manual",
        sourceId: hit ? hit.sourceId : entry.name,
        release: entry.release || (hit ? hit.release || "" : ""),
        kind: entry.kind || (hit ? hit.kind || "" : ""),
        albumType: entry.albumType || (hit ? hit.albumType || "" : ""),
        trackCount: hit ? hit.trackCount : undefined,
      };
    }).filter((entry) => {
      if (passesNomination(key, entry)) return true;
      out.dropped += 1;
      return false;
    });
    out.lineups[key] = entries;
  }
  if (out.dropped) console.log(`artists.md: dropped ${out.dropped} invalid entries`);
  writeFileSync(join(root, "data/featured.json"), JSON.stringify(out.lineups ? { lineups: out.lineups } : out, null, 2));
};

buildFeatured();

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const file of files) {
  if (!existsSync(join(root, file))) throw new Error(`missing ${file}`);
  cpSync(join(root, file), join(dist, file));
}

for (const dir of dirs) {
  if (!existsSync(join(root, dir))) throw new Error(`missing ${dir}`);
  cpSync(join(root, dir), join(dist, dir), { recursive: true });
}

for (const script of scripts) {
  execFileSync(process.execPath, ["--check", join(root, script)], { stdio: "inherit" });
}

for (const json of jsons) {
  JSON.parse(readFileSync(join(root, json), "utf8"));
}

console.log("build ok:", files.length, "files,", dirs.length, "dirs,", scripts.length, "scripts,", jsons.length, "json");
