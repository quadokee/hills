import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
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
