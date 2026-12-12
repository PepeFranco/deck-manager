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

// Groups cards by how many copies (of anything) a target still needs, where a
// target is a deck or a pair of decks: { total, shorts: { cardName: copies } }.
// Each card's count is what the targets in that group need, so a count never
// exceeds its group's priority. A card reappears in a later group only when a
// target there needs more copies than the earlier groups did; counts are
// cumulative (x1 then x3 means 3 copies overall, not 4).
function groupByCopies(targets, countKey) {
  const byPriority = new Map(); // priority -> { cardName: most copies needed }
  targets.forEach(({ total, shorts }) => {
    if (!byPriority.has(total)) byPriority.set(total, {});
    const group = byPriority.get(total);
    Object.entries(shorts).forEach(([name, short]) => {
      group[name] = Math.max(group[name] || 0, short);
    });
  });

  const covered = {}; // cardName -> copies already listed in an earlier group
  return [...byPriority.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([priority, group]) => {
      const cards = Object.entries(group)
        .filter(([name, count]) => count > (covered[name] || 0))
        .map(([name, count]) => {
          covered[name] = count;
          return { name, [countKey]: count };
        })
        .sort((a, b) => a[countKey] - b[countKey] || a.name.localeCompare(b.name));
      return { priority, cards };
    })
    .filter((g) => g.cards.length > 0);
}

export function computeBuylistForFormat(formatId, { decks, byId, ownedCounts, consumed, bought }) {
  const unbuiltDecks = decks.filter((d) => !d.built && (formatId === "all" || !d.format || d.format === formatId));
  const availableFor = (name) => Math.max(0, (ownedCounts[name] || 0) - (consumed[name] || 0));

  // Copies per deck, counted by name so alternate arts add up
  const countsByDeck = unbuiltDecks.map((deck) => {
    const byName = {};
    [...deck.main, ...deck.extra, ...deck.side].forEach((id) => {
      const card = byId.get(Number(id));
      if (card) byName[card.name] = (byName[card.name] || 0) + 1;
    });
    return byName;
  });

  const needed = {}; // cardName -> { needed: count, decks: Set }
  const deckTargets = countsByDeck.map((counts, i) => {
    const shorts = {};
    let total = 0;
    Object.entries(counts).forEach(([name, count]) => {
      const short = count - availableFor(name);
      if (short <= 0) return;
      total += short;
      if (!needed[name]) needed[name] = { needed: 0, decks: new Set() };
      needed[name].needed = Math.max(needed[name].needed, short);
      needed[name].decks.add(unbuiltDecks[i].name);
      if (!bought.has(name)) shorts[name] = short;
    });
    return { total, shorts };
  });
  const missingCards = Object.entries(needed)
    .map(([name, info]) => ({ name, needed: info.needed, decks: [...info.decks] }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const pending = missingCards.filter((c) => !bought.has(c.name));
  const groupedByPriority = groupByCopies(deckTargets, "needed");

  // Cards needed to sleeve any 2 unbuilt decks at the same time (worst-case pair per card)
  const countsByCard = {};
  const decksByCard = {};
  countsByDeck.forEach((counts, i) => {
    Object.entries(counts).forEach(([name, count]) => {
      (countsByCard[name] ||= []).push(count);
      (decksByCard[name] ||= new Set()).add(unbuiltDecks[i].name);
    });
  });
  const simultaneousCards = Object.entries(countsByCard)
    .map(([name, counts]) => {
      const sorted = [...counts].sort((a, b) => b - a);
      const needed2 = sorted[0] + (sorted[1] || 0);
      const available = availableFor(name);
      const short = needed2 - available;
      return { name, needed: needed2, owned: available, short, decks: [...decksByCard[name]] };
    })
    .filter((c) => c.short > 0)
    .sort((a, b) => a.short - b.short || a.name.localeCompare(b.name));

  // Every pair of decks and what it's short on. Cards marked as bought count
  // as covered, matching the list.
  const pairTargets = [];
  for (let i = 0; i < countsByDeck.length; i++) {
    for (let j = i + 1; j < countsByDeck.length; j++) {
      const a = countsByDeck[i];
      const b = countsByDeck[j];
      const shorts = {};
      let total = 0;
      new Set([...Object.keys(a), ...Object.keys(b)]).forEach((name) => {
        if (bought.has(name)) return;
        const short = (a[name] || 0) + (b[name] || 0) - availableFor(name);
        if (short > 0) {
          total += short;
          shorts[name] = short;
        }
      });
      pairTargets.push({ total, shorts });
    }
  }
  const any2GroupedByPriority = groupByCopies(pairTargets, "short");

  return { unbuiltDecks, missingCards, pending, groupedByPriority, simultaneousCards, any2GroupedByPriority };
}
