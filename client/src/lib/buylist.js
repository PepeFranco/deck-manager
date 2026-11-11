// Pure buylist computation, shared between the live Buylist page and the
// static HTML export (which needs to compute this for every format at once).

export function computeConsumed(decks, byId) {
  const map = {};
  decks.filter((d) => d.built).forEach((d) => {
    [...d.main, ...d.extra, ...d.side].forEach((id) => {
      const card = byId.get(id);
      if (card) map[card.name] = (map[card.name] || 0) + 1;
    });
  });
  return map;
}

export function computeBuylistForFormat(formatId, { decks, byId, ownedCounts, consumed, bought }) {
  const unbuiltDecks = decks.filter((d) => !d.built && (formatId === "all" || !d.format || d.format === formatId));

  const needed = {}; // cardName -> { needed: count, decks: Set }
  unbuiltDecks.forEach((deck) => {
    const idCounts = {};
    [...deck.main, ...deck.extra, ...deck.side].forEach((id) => {
      idCounts[id] = (idCounts[id] || 0) + 1;
    });
    Object.entries(idCounts).forEach(([id, count]) => {
      const card = byId.get(Number(id));
      if (!card) return;
      const owned = ownedCounts[card.name] || 0;
      const used = consumed[card.name] || 0;
      const available = Math.max(0, owned - used);
      const short = count - available;
      if (short > 0) {
        if (!needed[card.name]) needed[card.name] = { needed: 0, decks: new Set() };
        needed[card.name].needed = Math.max(needed[card.name].needed, short);
        needed[card.name].decks.add(deck.name);
      }
    });
  });
  const missingCards = Object.entries(needed)
    .map(([name, info]) => ({ name, needed: info.needed, decks: [...info.decks] }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const pending = missingCards.filter((c) => !bought.has(c.name));

  const deckMissingCounts = {};
  unbuiltDecks.forEach((deck) => {
    let missing = 0;
    const idCounts = {};
    [...deck.main, ...deck.extra, ...deck.side].forEach((id) => {
      idCounts[id] = (idCounts[id] || 0) + 1;
    });
    Object.entries(idCounts).forEach(([id, count]) => {
      const card = byId.get(Number(id));
      if (!card) return;
      const owned = ownedCounts[card.name] || 0;
      const used = consumed[card.name] || 0;
      const available = Math.max(0, owned - used);
      if (available < count) missing += count - available;
    });
    deckMissingCounts[deck.name] = missing;
  });

  const groups = new Map();
  pending.forEach((item) => {
    const priority = Math.min(...item.decks.map((d) => deckMissingCounts[d] ?? Infinity));
    if (!isFinite(priority)) return;
    if (!groups.has(priority)) groups.set(priority, []);
    groups.get(priority).push(item);
  });
  const groupedByPriority = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([priority, cards]) => ({ priority, cards }));

  // Cards needed to sleeve any 2 unbuilt decks at the same time (worst-case pair per card)
  const countsByCard = {};
  const decksByCard = {};
  unbuiltDecks.forEach((deck) => {
    const idCounts = {};
    [...deck.main, ...deck.extra, ...deck.side].forEach((id) => {
      idCounts[id] = (idCounts[id] || 0) + 1;
    });
    Object.entries(idCounts).forEach(([id, count]) => {
      const card = byId.get(Number(id));
      if (!card) return;
      if (!countsByCard[card.name]) countsByCard[card.name] = [];
      countsByCard[card.name].push(count);
      if (!decksByCard[card.name]) decksByCard[card.name] = new Set();
      decksByCard[card.name].add(deck.name);
    });
  });
  const simultaneousCards = Object.entries(countsByCard)
    .map(([name, counts]) => {
      const sorted = [...counts].sort((a, b) => b - a);
      const needed2 = sorted[0] + (sorted[1] || 0);
      const owned = ownedCounts[name] || 0;
      const used = consumed[name] || 0;
      const available = Math.max(0, owned - used);
      const short = needed2 - available;
      return { name, needed: needed2, owned: available, short, decks: [...decksByCard[name]] };
    })
    .filter((c) => c.short > 0)
    .sort((a, b) => a.short - b.short || a.name.localeCompare(b.name));

  const pairTotals = {};
  for (let i = 0; i < unbuiltDecks.length; i++) {
    for (let j = i + 1; j < unbuiltDecks.length; j++) {
      const d1 = unbuiltDecks[i];
      const d2 = unbuiltDecks[j];
      const combined = {};
      [...d1.main, ...d1.extra, ...d1.side, ...d2.main, ...d2.extra, ...d2.side].forEach((id) => {
        combined[id] = (combined[id] || 0) + 1;
      });
      let total = 0;
      Object.entries(combined).forEach(([id, count]) => {
        const card = byId.get(Number(id));
        if (!card) return;
        const available = Math.max(0, (ownedCounts[card.name] || 0) - (consumed[card.name] || 0));
        total += Math.max(0, count - available);
      });
      if (!pairTotals[d1.name]) pairTotals[d1.name] = {};
      if (!pairTotals[d2.name]) pairTotals[d2.name] = {};
      pairTotals[d1.name][d2.name] = total;
      pairTotals[d2.name][d1.name] = total;
    }
  }
  const any2Pending = simultaneousCards.filter((c) => !bought.has(c.name));
  const any2Groups = new Map();
  any2Pending.forEach((item) => {
    let minPairTotal = Infinity;
    item.decks.forEach((deckName) => {
      const pairs = pairTotals[deckName];
      if (pairs) Object.values(pairs).forEach((t) => { minPairTotal = Math.min(minPairTotal, t); });
    });
    if (!isFinite(minPairTotal)) return;
    if (!any2Groups.has(minPairTotal)) any2Groups.set(minPairTotal, []);
    any2Groups.get(minPairTotal).push(item);
  });
  const any2GroupedByPriority = [...any2Groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([priority, cards]) => ({ priority, cards }));

  return { unbuiltDecks, missingCards, pending, groupedByPriority, simultaneousCards, any2GroupedByPriority };
}
