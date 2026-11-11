// Builds a single self-contained HTML file (no external requests) that shows
// the buylist as a checklist for every retro format, for offline use on a
// phone at a store. Checked state persists in that file's own localStorage.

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
  <div class="progress" id="progress"></div>
</header>
<main id="main"></main>
<footer>Generated ${esc(generatedAt)} (${esc(imageSizeLabel)}) &middot; offline checklist, open in the app to sync changes back</footer>
<script>
const DATA = ${JSON.stringify(payload)};
const IMAGES = ${JSON.stringify(imagesByName)};
const STORAGE_KEY = "buylist_export_checked";

function loadChecked() {
  try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY)) || []); }
  catch { return new Set(); }
}
function saveChecked(set) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
}
let checked = loadChecked();

let formatId = document.getElementById("formatSelect").value;
let mode = "any1";

function key(fmt, m, name) { return fmt + "|" + m + "|" + name; }

function render() {
  const groups = DATA[formatId][mode];
  const main = document.getElementById("main");
  main.innerHTML = "";
  let total = 0, done = 0;

  if (!groups.length) {
    main.innerHTML = '<p class="empty">Nothing missing for this format.</p>';
  }

  groups.forEach((g) => {
    const div = document.createElement("div");
    div.className = "group";
    const h2 = document.createElement("h2");
    h2.textContent = g.heading;
    const countSpan = document.createElement("span");
    countSpan.className = "count";
    countSpan.textContent = g.cards.length + " card" + (g.cards.length !== 1 ? "s" : "");
    h2.appendChild(countSpan);
    div.appendChild(h2);

    const ul = document.createElement("ul");
    g.cards.forEach((c) => {
      total++;
      const k = key(formatId, mode, c.name);
      const isChecked = checked.has(k);
      if (isChecked) done++;

      const li = document.createElement("li");
      if (isChecked) li.classList.add("checked");
      const label = document.createElement("label");

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = isChecked;
      cb.addEventListener("change", () => {
        if (cb.checked) checked.add(k); else checked.delete(k);
        saveChecked(checked);
        li.classList.toggle("checked", cb.checked);
        updateProgress();
      });

      const thumbSrc = IMAGES[c.name];
      let thumb;
      if (thumbSrc) {
        thumb = document.createElement("img");
        thumb.className = "thumb";
        thumb.src = thumbSrc;
        thumb.alt = c.name;
      } else {
        thumb = document.createElement("div");
        thumb.className = "thumb thumb-fallback";
        thumb.textContent = c.name;
      }

      const qty = document.createElement("span");
      qty.className = "qty";
      qty.textContent = c.count + "x";

      const name = document.createElement("span");
      name.className = "cname";
      name.textContent = c.name;

      label.appendChild(cb);
      label.appendChild(thumb);
      label.appendChild(qty);
      label.appendChild(name);
      li.appendChild(label);
      ul.appendChild(li);
    });
    div.appendChild(ul);
    main.appendChild(div);
  });

  updateProgressCounts(total, done);
}

function updateProgressCounts(total, done) {
  document.getElementById("progress").textContent = total
    ? done + " / " + total + " checked off"
    : "";
}

function updateProgress() {
  const groups = DATA[formatId][mode];
  let total = 0, done = 0;
  groups.forEach((g) => g.cards.forEach((c) => {
    total++;
    if (checked.has(key(formatId, mode, c.name))) done++;
  }));
  updateProgressCounts(total, done);
}

document.getElementById("formatSelect").addEventListener("change", (e) => {
  formatId = e.target.value;
  render();
});

document.getElementById("mode-any1").addEventListener("click", () => {
  mode = "any1";
  document.getElementById("mode-any1").classList.add("active");
  document.getElementById("mode-any2").classList.remove("active");
  render();
});
document.getElementById("mode-any2").addEventListener("click", () => {
  mode = "any2";
  document.getElementById("mode-any2").classList.add("active");
  document.getElementById("mode-any1").classList.remove("active");
  render();
});

render();
</script>
</body>
</html>
`;
}
