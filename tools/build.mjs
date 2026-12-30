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
const nomOrder = ["album", "favorite", "track", "beat", "producer", "breakout", "hype", "streamer", "underground", "oldschool"];
const maxPerNom = 5;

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
    sections[currentKey].push({ name: parts[0], sub: parts[1] || "", photo: parts[2] || "" });
  }
  return sections;
};

const buildFeatured = () => {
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
  const out = { lineups: {} };
  for (const key of nomOrder) {
    const entries = (parsed[key] || []).slice(0, maxPerNom).map((entry) => {
      const hit = find(key, entry.name);
      return {
        name: hit ? hit.name : entry.name,
        sub: entry.sub || (hit ? hit.sub : ""),
        photo: entry.photo || (hit ? hit.photo : ""),
        source: hit ? hit.source : "manual",
        sourceId: hit ? hit.sourceId : entry.name,
      };
    });
    out.lineups[key] = entries;
  }
  writeFileSync(join(root, "data/featured.json"), JSON.stringify(out, null, 2));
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
