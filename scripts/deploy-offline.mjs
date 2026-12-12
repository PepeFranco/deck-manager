// Publishes the offline phone app to GitHub Pages, together with your current
// decks, collection, card database and every card image.
//
//   npm run deploy:offline            build + publish (needs `npm run dev` running)
//   npm run deploy:offline -- --no-push   build into .offline-deploy/ only
//
// The site is committed to the `gh-pages` branch through a separate git
// worktree in .offline-deploy/, so `main` and your working tree are never
// touched. Each deploy replaces the single commit on gh-pages, so the branch
// doesn't grow with every data refresh.

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = process.env.DECK_API || "http://localhost:4001";
const BRANCH = "gh-pages";
const worktree = path.join(root, ".offline-deploy");
const site = path.join(root, "client", "dist-offline");
const imagesDir = path.join(root, "server", "data", "images");
const push = !process.argv.includes("--no-push");

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, stdio: "inherit", ...opts });
const git = (args, opts = {}) => execFileSync("git", args, { cwd: worktree, encoding: "utf8", ...opts });

async function get(p) {
  const res = await fetch(API + p);
  if (!res.ok) throw new Error(`${p} returned HTTP ${res.status}`);
  return res.json();
}

// 1. Data, straight from the local server so it matches what the app shows.
let cards, collection, decks;
try {
  [cards, collection, decks] = await Promise.all([get("/api/cards/all"), get("/api/collection"), get("/api/decks")]);
} catch (err) {
  console.error(`Couldn't read from the local server at ${API} (${err.message}).`);
  console.error(`Start it with "npm run dev" and run this again.`);
  process.exit(1);
}

// 2. Build the app.
run("npx", ["vite", "build", "--mode", "offline"], { cwd: path.join(root, "client") });

// 3. Add data and images.
const images = fs.readdirSync(imagesDir).filter((f) => f.endsWith(".jpg")).sort();
const exportedAt = new Date().toISOString();
const data = JSON.stringify({ version: 1, exportedAt, cards, collection, decks, images });
fs.mkdirSync(path.join(site, "data"), { recursive: true });
fs.writeFileSync(path.join(site, "data", "data.json"), data);
const imageBytes = images.reduce((s, f) => s + fs.statSync(path.join(imagesDir, f)).size, 0);
fs.writeFileSync(
  path.join(site, "data", "version.json"),
  JSON.stringify({ exportedAt, bytes: data.length + imageBytes, decks: decks.length, images: images.length })
);
fs.cpSync(imagesDir, path.join(site, "images"), { recursive: true });
fs.writeFileSync(path.join(site, ".nojekyll"), "");
console.log(`Site built: ${decks.length} decks, ${collection.length} collection entries, ${images.length} images.`);

// 4. Commit to gh-pages in the deploy worktree.
if (!fs.existsSync(path.join(worktree, ".git"))) {
  const remoteHas = execFileSync("git", ["ls-remote", "--heads", "origin", BRANCH], { cwd: root, encoding: "utf8" }).trim();
  if (remoteHas) {
    run("git", ["fetch", "origin", `${BRANCH}:${BRANCH}`]);
    run("git", ["worktree", "add", worktree, BRANCH]);
  } else {
    run("git", ["worktree", "add", "--orphan", "-b", BRANCH, worktree]);
  }
}
run("rsync", ["-a", "--delete", "--exclude", ".git", `${site}/`, `${worktree}/`]);
git(["add", "-A"], { stdio: "inherit" });

const hasCommit = (() => {
  try { git(["rev-parse", "--verify", "-q", "HEAD"], { stdio: "pipe" }); return true; } catch { return false; }
})();
const unchanged = hasCommit && (() => {
  try { git(["diff", "--cached", "--quiet"]); return true; } catch { return false; }
})();

if (unchanged) {
  console.log("Nothing changed since the last deploy.");
} else {
  const message = `Offline app ${exportedAt}`;
  git(["commit", "-q", ...(hasCommit ? ["--amend"] : []), "-m", message], { stdio: "inherit" });
  console.log(`Committed to ${BRANCH}.`);
}

// 5. Publish.
const remote = execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" }).trim();
const m = remote.match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/);
const url = m ? `https://${m[1].toLowerCase()}.github.io/${m[2]}/` : "(your GitHub Pages URL)";
if (!push) {
  console.log(`Skipped pushing (--no-push). The site is in ${path.relative(root, worktree)}/.`);
} else if (unchanged) {
  console.log(`Site: ${url}`);
} else {
  // gh-pages only ever holds the latest build, so replacing it is intended.
  git(["push", "--force", "origin", BRANCH], { stdio: "inherit" });
  console.log(`Published. It's live at ${url} within a minute or two.`);
}
