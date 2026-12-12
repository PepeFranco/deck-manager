// Builds a single self-contained HTML file (no external requests) that shows
// the buylist as a checklist for every retro format, for offline use on a
// phone at a store. Checked copies persist (per card name, across formats)
// in that file's own localStorage.

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function buildBuylistExportHtml(formats, dataByFormat, imagesByName = {}) {
  // formats: [{ id, label }], in display order
  // dataByFormat: { [formatId]: { groupedByPriority, any2GroupedByPriority } }
  // imagesByName: { [cardName]: dataUrl } — pre-fetched and base64-encoded so
  // the exported file has zero external dependencies once downloaded.
  const payload = {};
  formats.forEach(({ id }) => {
    const d = dataByFormat[id];
    payload[id] = {
      any1: d.groupedByPriority.map((g) => ({
        heading: g.priority === 1 ? "Completes a deck" : `${g.priority} missing from nearest deck`,
        cards: g.cards.map((c) => ({ name: c.name, count: c.needed })),
      })),
      any2: d.any2GroupedByPriority.map((g) => ({
        heading: g.priority === 1 ? "Completes a pair of decks" : `${g.priority} missing from nearest pair`,
        cards: g.cards.map((c) => ({ name: c.name, count: c.short })),
      })),
    };
  });

  const optionsHtml = formats.map(({ id, label }) => `<option value="${esc(id)}">${esc(label)}</option>`).join("");
  const generatedAt = new Date().toLocaleString();
  const imageBytes = Object.values(imagesByName).reduce((s, u) => s + u.length, 0);
  const imageSizeLabel = imageBytes > 1024 * 1024
    ? `${(imageBytes / (1024 * 1024)).toFixed(1)} MB of images`
    : `${Math.round(imageBytes / 1024)} KB of images`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>Buylist Checklist</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #fff;
    color: #111;
    padding-bottom: 3rem;
  }
  header {
    position: sticky;
    top: 0;
    background: #fff;
    border-bottom: 1px solid #e5e5e5;
    padding: 0.75rem 1rem;
    z-index: 10;
  }
  h1 { font-size: 1.1rem; margin: 0 0 0.6rem; }
  .controls { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
  select, button {
    font-size: 0.95rem;
    padding: 0.5rem 0.7rem;
    border: 1px solid #ccc;
    border-radius: 8px;
    background: #fff;
    color: #111;
  }
  select { flex: 1; min-width: 140px; }
  .mode-toggle { display: flex; border: 1px solid #ccc; border-radius: 8px; overflow: hidden; }
  .mode-toggle button { border: none; border-radius: 0; flex: 1; }
  .mode-toggle button.active { background: #111; color: #fff; }
  .progress { font-size: 0.8rem; color: #777; margin-top: 0.5rem; }
  main { padding: 0.75rem 1rem; }
  .group { margin-bottom: 1.5rem; }
  .group h2 {
    font-size: 0.85rem;
    font-weight: 600;
    color: #333;
    border-bottom: 1px solid #eee;
    padding-bottom: 0.35rem;
    margin: 0 0 0.5rem;
  }
  .group h2 .count { color: #999; font-weight: 400; margin-left: 0.4rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid #f2f2f2; }
  label {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.65rem 0.1rem;
    font-size: 0.95rem;
    cursor: pointer;
  }
  input[type=checkbox] { width: 1.15rem; height: 1.15rem; flex-shrink: 0; }
  .thumb {
    width: 3.6rem;
    height: 5.25rem;
    flex-shrink: 0;
    border-radius: 5px;
    object-fit: cover;
    border: 1px solid #eee;
    background: #f5f5f5;
  }
  .thumb-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-size: 0.65rem;
    line-height: 1.15;
    color: #bbb;
    padding: 0.2rem;
  }
  .qty {
    font-weight: 600;
    color: #b91c1c;
    min-width: 2.2rem;
  }
  .cname { flex: 1; }
  li.checked label { color: #aaa; }
  li.checked .cname { text-decoration: line-through; }
  li.checked .qty { color: #ccc; }
  .empty { color: #999; font-size: 0.9rem; padding: 1rem 0; }
  footer { padding: 1rem; font-size: 0.7rem; color: #bbb; text-align: center; }
</style>
</head>
<body>
<header>
  <h1>Buylist Checklist</h1>
  <div class="controls">
    <select id="formatSelect">${optionsHtml}</select>
    <div class="mode-toggle">
      <button id="mode-any1" class="active">Any 1 deck</button>
      <button id="mode-any2">Any 2 decks</button>
    </div>
  </div>
  <div class="controls" style="margin-top:0.5rem">
    <div class="mode-toggle">
      <button id="group-completion" class="active">By completion</button>
      <button id="group-letter">A–Z</button>
    </div>
    <button id="showCheckedBtn">Show checked</button>
  </div>
  <div class="progress" id="progress"></div>
</header>
<main id="main"></main>
<footer>Generated ${esc(generatedAt)} (${esc(imageSizeLabel)}) &middot; offline checklist, open in the app to sync changes back</footer>
<script>
const DATA = ${JSON.stringify(payload)};
const IMAGES = ${JSON.stringify(imagesByName)};
// Checks are stored as "copies acquired" per card name, independent of
// format and mode, so they carry over when switching the dropdown.
const STORAGE_KEY = "buylist_export_got";
const LEGACY_KEY = "buylist_export_checked";
const PREFS_KEY = "buylist_export_prefs";

function loadGot() {
  let got = {};
  try { got = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { got = {}; }
  // Migrate the old per-format/per-mode checked set: a checked card counted
  // as all copies acquired for that format.
  try {
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY));
    if (Array.isArray(legacy)) {
      legacy.forEach((k) => {
        const [fmt, m, ...rest] = k.split("|");
        const name = rest.join("|");
        const groups = DATA[fmt] && DATA[fmt][m];
        if (!groups) return;
        groups.forEach((g) => g.cards.forEach((c) => {
          if (c.name === name) got[name] = Math.max(got[name] || 0, c.count);
        }));
      });
      localStorage.removeItem(LEGACY_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(got));
    }
  } catch { /* ignore bad legacy data */ }
  return got;
}
function saveGot() { localStorage.setItem(STORAGE_KEY, JSON.stringify(got)); }
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; }
}
function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify({ formatId, mode, groupBy, showChecked }));
}

let got = loadGot();
const prefs = loadPrefs();
const formatSelect = document.getElementById("formatSelect");
if (prefs.formatId && DATA[prefs.formatId]) formatSelect.value = prefs.formatId;
let formatId = formatSelect.value;
let mode = prefs.mode === "any2" ? "any2" : "any1";
let groupBy = prefs.groupBy === "letter" ? "letter" : "completion";
let showChecked = !!prefs.showChecked;

function gotFor(name, count) { return Math.min(got[name] || 0, count); }

function letterOf(name) {
  const ch = name.replace(/^["'\\s]+/, "").charAt(0).toUpperCase();
  return ch >= "A" && ch <= "Z" ? ch : "#";
}

function currentGroups() {
  const groups = DATA[formatId][mode];
  if (groupBy === "completion") return groups;
  const byName = new Map();
  groups.forEach((g) => g.cards.forEach((c) => {
    const prev = byName.get(c.name);
    if (!prev || c.count > prev.count) byName.set(c.name, c);
  }));
  const cards = [...byName.values()].sort((a, b) =>
    a.name.replace(/^["'\\s]+/, "").localeCompare(b.name.replace(/^["'\\s]+/, ""))
  );
  const byLetter = new Map();
  cards.forEach((c) => {
    const L = letterOf(c.name);
    if (!byLetter.has(L)) byLetter.set(L, []);
    byLetter.get(L).push(c);
  });
  return [...byLetter.entries()]
    .sort((a, b) => (a[0] === "#" ? -1 : b[0] === "#" ? 1 : a[0].localeCompare(b[0])))
    .map(([L, cs]) => ({ heading: L, cards: cs }));
}

function makeThumb(name) {
  const src = IMAGES[name];
  if (src) {
    const img = document.createElement("img");
    img.className = "thumb";
    img.src = src;
    img.alt = name;
    return img;
  }
  const d = document.createElement("div");
  d.className = "thumb thumb-fallback";
  d.textContent = name;
  return d;
}

function render() {
  const groups = currentGroups();
  const main = document.getElementById("main");
  main.innerHTML = "";
  let total = 0, done = 0, rendered = 0;

  // A card can be in several groups with cumulative counts, so overall
  // progress uses its highest count only.
  const maxCounts = new Map();
  groups.forEach((g) => g.cards.forEach((c) => {
    maxCounts.set(c.name, Math.max(maxCounts.get(c.name) || 0, c.count));
  }));
  maxCounts.forEach((count, name) => {
    total += count;
    done += gotFor(name, count);
  });

  groups.forEach((g) => {
    let groupLeft = 0;
    const ul = document.createElement("ul");
    g.cards.forEach((c) => {
      const have = gotFor(c.name, c.count);
      groupLeft += c.count - have;
      for (let i = 0; i < c.count; i++) {
        const isChecked = i < have;
        if (isChecked && !showChecked) continue;

        const li = document.createElement("li");
        if (isChecked) li.classList.add("checked");
        const label = document.createElement("label");

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = isChecked;
        cb.addEventListener("change", () => {
          const cur = gotFor(c.name, c.count);
          const next = cb.checked ? cur + 1 : cur - 1;
          if (next <= 0) delete got[c.name]; else got[c.name] = next;
          saveGot();
          // Small delay so the tap registers visually before the row hides
          setTimeout(render, cb.checked && !showChecked ? 250 : 0);
        });

        const qty = document.createElement("span");
        qty.className = "qty";
        qty.textContent = c.count > 1 ? (i + 1) + "/" + c.count : "1x";

        const name = document.createElement("span");
        name.className = "cname";
        name.textContent = c.name;

        label.appendChild(cb);
        label.appendChild(makeThumb(c.name));
        label.appendChild(qty);
        label.appendChild(name);
        li.appendChild(label);
        ul.appendChild(li);
        rendered++;
      }
    });
    if (!ul.children.length) return;

    const div = document.createElement("div");
    div.className = "group";
    const h2 = document.createElement("h2");
    h2.textContent = g.heading;
    const countSpan = document.createElement("span");
    countSpan.className = "count";
    countSpan.textContent = groupLeft + " left";
    h2.appendChild(countSpan);
    div.appendChild(h2);
    div.appendChild(ul);
    main.appendChild(div);
  });

  if (!total) {
    main.innerHTML = '<p class="empty">Nothing missing for this format.</p>';
  } else if (!rendered) {
    main.innerHTML = '<p class="empty">Everything checked off. Tap "Show checked" to review.</p>';
  }

  document.getElementById("progress").textContent = total
    ? done + " / " + total + " copies checked off"
    : "";
  document.getElementById("showCheckedBtn").textContent = showChecked ? "Hide checked" : "Show checked";
  setActive("mode-any1", mode === "any1");
  setActive("mode-any2", mode === "any2");
  setActive("group-completion", groupBy === "completion");
  setActive("group-letter", groupBy === "letter");
  savePrefs();
}

function setActive(id, on) { document.getElementById(id).classList.toggle("active", on); }

formatSelect.addEventListener("change", (e) => { formatId = e.target.value; render(); });
document.getElementById("mode-any1").addEventListener("click", () => { mode = "any1"; render(); });
document.getElementById("mode-any2").addEventListener("click", () => { mode = "any2"; render(); });
document.getElementById("group-completion").addEventListener("click", () => { groupBy = "completion"; render(); });
document.getElementById("group-letter").addEventListener("click", () => { groupBy = "letter"; render(); });
document.getElementById("showCheckedBtn").addEventListener("click", () => { showChecked = !showChecked; render(); });

render();
</script>
</body>
</html>
`;
}
