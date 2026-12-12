// In-browser stand-in for server/index.js, used by the offline build. It
// answers the same /api routes with the same response shapes, so the hooks and
// pages work unchanged. Keep it in step with the server when routes change.
//
// createApi({ load, save }) — load() resolves to { cards, collection, decks };
// save(key, value) persists one of them after a change.

const safeName = (name) => name.trim().replace(/[^a-zA-Z0-9 _\-().]/g, "");
const sameFormat = (a, b) => (a || null) === (b || null);

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export function createApi({ load, save }) {
  let state = null;
  let cardsByName = null;
  let loading = null;

  const ready = () => {
    loading ||= load().then((s) => {
      state = s;
      cardsByName = new Map(s.cards.map((c) => [c.name.toLowerCase(), c]));
    });
    return loading;
  };

  const findDeck = (format, name) =>
    state.decks.findIndex((d) => sameFormat(d.format, format) && d.name === name);

  // ── Cards ────────────────────────────────────────────────────────────────
  function searchCards(params) {
    const fname = params.get("fname");
    const type = params.get("type");
    const attribute = params.get("attribute");
    const race = params.get("race");
    const level = params.get("level");
    const num = Number(params.get("num") ?? 20);
    const offset = Number(params.get("offset") ?? 0);

    let results = state.cards;
    if (fname) {
      const q = fname.toLowerCase();
      results = results.filter((c) => c.name.toLowerCase().includes(q));
    }
    if (type) results = results.filter((c) => c.type === type);
    if (attribute) results = results.filter((c) => c.attribute === attribute);
    if (race) results = results.filter((c) => c.race === race);
    if (level) results = results.filter((c) => String(c.level) === String(level));
    return json({ data: results.slice(offset, offset + num), total: results.length });
  }

  // ── Collection ───────────────────────────────────────────────────────────
  async function addToCollection(entry) {
    if (!entry.Name) return json({ error: "Name is required" }, 400);
    entry = { ...entry };
    const card = cardsByName.get(entry.Name.toLowerCase());
    if (card) {
      entry.ID = String(card.id);
      entry.Type = card.type || "";
      entry.ATK = card.atk != null ? String(card.atk) : "";
      entry.DEF = card.def != null ? String(card.def) : "";
      entry.Level = card.level != null ? String(card.level) : "";
      entry["Card Type"] = card.race || "";
      entry.Attribute = card.attribute || "";
      entry.Archetype = card.archetype || "";
      if (card.tcg_date) {
        const d = new Date(card.tcg_date);
        entry["Earliest Date"] =
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
      }
    }
    entry["In Deck"] = entry["In Deck"] || "";
    entry["Is Speed Duel"] = entry["Is Speed Duel"] || "No";
    entry["Is Speed Duel Legal"] = entry["Is Speed Duel Legal"] || "";
    entry.Keep = entry.Keep || "";
    entry.Price = entry.Price || "";
    entry.Scale = entry.Scale || "";
    entry["Link Scale"] = entry["Link Scale"] || "";
    entry.field23 = ""; entry.field24 = ""; entry.field25 = "";

    state.collection = [...state.collection, entry];
    await save("collection", state.collection);
    return json(state.collection);
  }

  async function removeFromCollection({ Name, Code }) {
    if (!Name) return json({ error: "Name is required" }, 400);
    const idx = state.collection.findIndex((c) => c.Name === Name && (Code === undefined || c.Code === Code));
    if (idx === -1) return json({ error: "Card not found in collection" }, 404);
    state.collection = state.collection.filter((_, i) => i !== idx);
    await save("collection", state.collection);
    return json(state.collection);
  }

  // ── Decks ────────────────────────────────────────────────────────────────
  async function createDeck({ name, main = [], extra = [], side = [], format }) {
    if (!name?.trim()) return json({ error: "Name is required" }, 400);
    const cleaned = safeName(name);
    if (findDeck(format, cleaned) !== -1) return json({ error: "Deck already exists" }, 409);
    const deck = { name: cleaned, main, extra, side, ...(format && { format }), built: false, records: [] };
    state.decks = [...state.decks, deck];
    await save("decks", state.decks);
    return json(deck);
  }

  async function updateDeck(format, name, body) {
    const idx = findDeck(format, name);
    if (idx === -1) return json({ error: "Deck not found" }, 404);
    const { main = [], extra = [], side = [], newName, built, records, notes } = body;
    // eslint-disable-next-line no-unused-vars
    const { name: _n, main: _m, extra: _e, side: _s, format: _f, ...meta } = state.decks[idx];
    if (built !== undefined) meta.built = built;
    if (records !== undefined) meta.records = records;
    if (notes !== undefined) meta.notes = notes;

    // A rename onto an existing name replaces that deck, as the server's file
    // write does.
    const finalName = newName && newName !== name ? safeName(newName) : name;
    const deck = { name: finalName, main, extra, side, ...(format && { format }), ...meta };
    state.decks = state.decks
      .map((d, i) => (i === idx ? deck : d))
      .filter((d, i) => i === idx || !(sameFormat(d.format, format) && d.name === finalName));
    await save("decks", state.decks);
    return json(deck);
  }

  async function deleteDeck(format, name) {
    const idx = findDeck(format, name);
    if (idx === -1) return json({ error: "Deck not found" }, 404);
    state.decks = state.decks.filter((_, i) => i !== idx);
    await save("decks", state.decks);
    return json({ ok: true });
  }

  // ── Router ───────────────────────────────────────────────────────────────
  async function route(method, url, body) {
    const parts = url.pathname.replace(/^\/api\//, "").split("/").map(decodeURIComponent);
    const [resource, a, b] = parts;

    if (resource === "cards") {
      if (method !== "GET") return null;
      if (a === "all" && parts.length === 2) return json(state.cards);
      if (a === "search" && parts.length === 2) return searchCards(url.searchParams);
      if (parts.length === 2) {
        const card = state.cards.find((c) => String(c.id) === a);
        return card ? json({ data: [card] }) : json({ error: "Card not found" }, 404);
      }
    }

    if (resource === "collection" && parts.length === 1) {
      if (method === "GET") return json(state.collection);
      if (method === "POST") return addToCollection(body);
      if (method === "DELETE") return removeFromCollection(body);
    }

    if (resource === "decks") {
      if (parts.length === 1) {
        if (method === "GET") return json(state.decks);
        if (method === "POST") return createDeck(body);
      }
      // /api/decks/:name is a legacy deck (no format); /api/decks/:format/:name
      const [format, name] = parts.length === 2 ? [null, a] : parts.length === 3 ? [a, b] : [];
      if (name !== undefined) {
        if (method === "GET") {
          const idx = findDeck(format, name);
          return idx === -1 ? json({ error: "Deck not found" }, 404) : json(state.decks[idx]);
        }
        if (method === "PUT") return updateDeck(format, name, body);
        if (method === "DELETE") return deleteDeck(format, name);
      }
    }
    return null;
  }

  return {
    async handle(method, url, body = {}) {
      try {
        await ready();
        return (await route(method, url, body)) || json({ error: `No offline route for ${method} ${url.pathname}` }, 404);
      } catch (err) {
        return json({ error: err.message }, 500);
      }
    },
  };
}
