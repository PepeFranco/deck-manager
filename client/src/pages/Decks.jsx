import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { exportAllDecks } from "../utils/exportCsv";
import { searchCards } from "../utils/searchCards";
import { imageUrl } from "../lib/paths";

function CardFilterModal({ cards, format, filterCards, onUpdate, filterMissingCards, onUpdateMissing, onClose }) {
  const [query, setQuery] = useState("");

  const byName = useMemo(() => {
    const m = new Map();
    cards.forEach((c) => m.set(c.name, c));
    return m;
  }, [cards]);

  const results = useMemo(() => searchCards(query, cards, format), [query, cards, format]);

  const addRequired = (name) => {
    const cur = filterCards[name] || 0;
    if (cur >= 3) return;
    onUpdate({ ...filterCards, [name]: cur + 1 });
  };
  const addMissing = (name) => onUpdateMissing(new Set([...filterMissingCards, name]));

  const adjust = (name, delta) => {
    const next = { ...filterCards };
    const val = Math.min(3, Math.max(0, (next[name] || 0) + delta));
    if (val <= 0) delete next[name]; else next[name] = val;
    onUpdate(next);
  };

  const removeMissing = (name) => {
    const next = new Set(filterMissingCards);
    next.delete(name);
    onUpdateMissing(next);
  };

  const selectedEntries = Object.entries(filterCards);
  const missingEntries = [...filterMissingCards];

  const CardTile = ({ name, badge, badgeClass, children }) => {
    const card = byName.get(name);
    return (
      <div className="relative group cursor-pointer">
        <div className={`rounded overflow-hidden border ${badgeClass ? "border-red-300" : "border-gray-200"}`}>
          {card
            ? <img src={imageUrl(card.id)} alt={name} className="w-full block" style={{ aspectRatio: "421/614", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
            : <div className="aspect-[421/614] bg-gray-100 flex items-center justify-center text-[9px] text-gray-400 p-1 text-center leading-tight">{name}</div>
          }
        </div>
        {badge && <span className={`absolute bottom-1 right-1 text-white text-xs font-bold px-1.5 py-0.5 rounded leading-none ${badgeClass || "bg-black"}`}>{badge}</span>}
        {children}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100 shrink-0">
        <h2 className="text-black font-bold text-sm">Filter by cards</h2>
        <button onClick={onClose} className="text-gray-400 hover:text-black text-xs">✕</button>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col gap-4 p-4">
        <input
          autoFocus
          type="text"
          placeholder="Search cards..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm text-black placeholder-gray-400 focus:outline-none focus:border-black shrink-0"
        />

        {selectedEntries.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-2">Requiring</p>
            <div className="grid grid-cols-3 gap-2">
              {selectedEntries.map(([name, count]) => (
                <CardTile key={name} name={name} badge={`×${count}`}>
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded flex items-center justify-center gap-1 p-1">
                    <button onClick={() => adjust(name, -1)} className="flex-1 text-[10px] bg-white hover:bg-gray-100 text-black font-bold py-1 rounded transition-colors">−</button>
                    <button onClick={() => adjust(name, 1)} className="flex-1 text-[10px] bg-white hover:bg-gray-100 text-black font-bold py-1 rounded transition-colors">+</button>
                  </div>
                </CardTile>
              ))}
            </div>
            <button onClick={() => onUpdate({})} className="mt-3 text-[10px] text-gray-400 hover:text-black w-full text-center transition-colors">Clear all</button>
          </div>
        )}

        {missingEntries.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-2">Missing from collection</p>
            <div className="grid grid-cols-3 gap-2">
              {missingEntries.map((name) => (
                <CardTile key={name} name={name} badge="?" badgeClass="bg-red-500">
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded flex flex-col items-center justify-center gap-1.5 p-1">
                    <button onClick={() => removeMissing(name)} className="w-full text-[10px] border border-white/60 hover:border-white text-white py-1 rounded transition-colors">Remove</button>
                  </div>
                </CardTile>
              ))}
            </div>
            <button onClick={() => onUpdateMissing(new Set())} className="mt-3 text-[10px] text-gray-400 hover:text-black w-full text-center transition-colors">Clear all</button>
          </div>
        )}

        {results.length > 0 && (
          <>
            {(selectedEntries.length > 0 || missingEntries.length > 0) && (
              <div className="border-t border-gray-100" />
            )}
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-2">Results</p>
              <div className="grid grid-cols-3 gap-2">
                {results.map((card) => (
                  <div key={card.id} className="relative group cursor-pointer">
                    <div className="rounded overflow-hidden border border-gray-200">
                      <img src={imageUrl(card.id)} alt={card.name} className="w-full block" style={{ aspectRatio: "421/614", objectFit: "cover" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    </div>
                    {filterCards[card.name] && (
                      <span className="absolute bottom-1 right-1 bg-black text-white text-xs font-bold px-1.5 py-0.5 rounded leading-none">×{filterCards[card.name]}</span>
                    )}
                    {filterMissingCards.has(card.name) && (
                      <span className="absolute bottom-1 right-1 bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded leading-none">?</span>
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded flex flex-col items-center justify-center gap-1.5 p-1">
                      <button onClick={(e) => { e.stopPropagation(); addRequired(card.name); }} className="w-full text-[10px] bg-white hover:bg-gray-100 text-black font-medium py-1 rounded transition-colors">In deck</button>
                      <button onClick={(e) => { e.stopPropagation(); addMissing(card.name); }} className="w-full text-[10px] border border-white/60 hover:border-white text-white py-1 rounded transition-colors">Missing</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        {query.trim() && results.length === 0 && (
          <p className="text-gray-400 text-sm">No cards found.</p>
        )}
      </div>
    </div>
  );
}

// Returns { cardName -> totalCopiesConsumedByBuiltDecks }
function buildConsumedPool(decks, byId) {
  const consumed = {};
  decks.filter((d) => d.built).forEach((d) => {
    [...d.main, ...d.extra, ...d.side].forEach((id) => {
      const card = byId.get(id);
      if (!card) return;
      consumed[card.name] = (consumed[card.name] || 0) + 1;
    });
  });
  return consumed;
}

// Pick up to 3 monsters that appear in the fewest other decks (most unique across all decks)
function getPreviewCards(deck, byId, allDecks) {
  // Count how many decks each card ID appears in
  const deckFreq = {};
  allDecks.forEach((d) => {
    const seen = new Set([...d.main, ...d.extra]);
    seen.forEach((id) => { deckFreq[id] = (deckFreq[id] || 0) + 1; });
  });

  // Deduplicate this deck's monsters and sort by cross-deck frequency ascending
  const seen = new Set();
  return [...deck.main, ...deck.extra]
    .filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      const card = byId.get(id);
      return card && !card.type?.includes("Spell") && !card.type?.includes("Trap");
    })
    .sort((a, b) => (deckFreq[a] || 0) - (deckFreq[b] || 0))
    .slice(0, 3)
    .map((id) => byId.get(id));
}

// Returns number of cards missing from a deck given available pool
function countMissing(deck, byId, ownedCounts, consumed) {
  if (!byId.size) return null;
  const needed = {};
  [...deck.main, ...deck.extra, ...deck.side].forEach((id) => {
    needed[id] = (needed[id] || 0) + 1;
  });
  let missing = 0;
  Object.entries(needed).forEach(([id, count]) => {
    const card = byId.get(Number(id));
    if (!card) return;
    const owned = ownedCounts[card.name] || 0;
    const usedByBuilt = consumed[card.name] || 0;
    const available = Math.max(0, owned - usedByBuilt);
    if (available < count) missing += count - available;
  });
  return missing;
}

export default function Decks({ deckState, collectionState, cardDb, formatState }) {
  const { decks, createDeck, deleteDeck, updateDeck, copyDeck } = deckState;
  const { ownedCounts } = collectionState;
  const { byId, cards } = cardDb;
  const format = formatState?.format;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [completionFilter, setCompletionFilter] = useState(() => {
    if (searchParams.get("incomplete") === "1") return "incomplete";
    return null;
  });
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [filterCards, setFilterCards] = useState(() => {
    const card = searchParams.get("card");
    return card ? { [card]: 1 } : {};
  });
  const [filterMissingCards, setFilterMissingCards] = useState(() => {
    const missing = searchParams.get("missing");
    return missing ? new Set([missing]) : new Set();
  });

  const prevFormatIdRef = useRef(format?.id);
  useEffect(() => {
    if (format?.id === prevFormatIdRef.current) return;
    prevFormatIdRef.current = format?.id;
    setFilterCards({});
    setFilterMissingCards(new Set());
    setCompletionFilter(null);
    setShowFilterModal(false);
  }, [format?.id]);

  const consumed = useMemo(() => buildConsumedPool(decks, byId), [decks, byId]);

  const formatDecks = useMemo(
    () => format?.id === "all" ? decks : decks.filter((d) => !d.format || d.format === format?.id),
    [decks, format]
  );

  const visibleDecks = useMemo(() => {
    let result = formatDecks;
    if (completionFilter === "complete") {
      result = result.filter((d) => {
        const missing = countMissing(d, byId, ownedCounts, d.built ? {} : consumed);
        return missing === 0 && d.main.length > 0;
      });
    } else if (completionFilter === "incomplete") {
      result = result.filter((d) => {
        const missing = countMissing(d, byId, ownedCounts, d.built ? {} : consumed);
        return missing !== null && missing > 0;
      });
    } else if (completionFilter === "unplayed") {
      result = result.filter((d) => {
        const missing = countMissing(d, byId, ownedCounts, d.built ? {} : consumed);
        const totalGames = (d.records || []).reduce((s, r) => s + r.wins + r.losses, 0);
        return missing === 0 && d.main.length > 0 && totalGames === 0;
      });
    } else if (completionFilter === "played") {
      result = result.filter((d) => {
        const missing = countMissing(d, byId, ownedCounts, d.built ? {} : consumed);
        const totalGames = (d.records || []).reduce((s, r) => s + r.wins + r.losses, 0);
        return missing === 0 && d.main.length > 0 && totalGames > 0;
      });
    }
    if (Object.keys(filterCards).length > 0) {
      result = result.filter((d) => {
        const allIds = [...d.main, ...d.extra, ...d.side];
        return Object.entries(filterCards).every(([cardName, required]) => {
          const count = allIds.filter((id) => byId.get(id)?.name === cardName).length;
          return count >= required;
        });
      });
    }
    if (filterMissingCards.size > 0) {
      result = result.filter((d) => {
        const allIds = [...d.main, ...d.extra, ...d.side];
        return [...filterMissingCards].every((cardName) => {
          const count = allIds.filter((id) => byId.get(id)?.name === cardName).length;
          if (count === 0) return false;
          const available = Math.max(0, (ownedCounts[cardName] || 0) - (consumed[cardName] || 0));
          return available < count;
        });
      });
    }
    return [...result].sort((a, b) => {
      const ma = countMissing(a, byId, ownedCounts, a.built ? {} : consumed) ?? 0;
      const mb = countMissing(b, byId, ownedCounts, b.built ? {} : consumed) ?? 0;
      return ma - mb;
    });
  }, [formatDecks, completionFilter, byId, ownedCounts, consumed, filterCards, filterMissingCards]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreateError("");
    try {
      const deckName = await createDeck(newName.trim(), format?.id === "all" ? undefined : format?.id);
      setNewName("");
      setCreating(false);
      navigate(format?.id
        ? `/decks/${format.id}/${encodeURIComponent(deckName)}`
        : `/decks/${encodeURIComponent(deckName)}`);
    } catch (err) {
      setCreateError(err.message);
    }
  };

  const toggleBuild = async (e, deck) => {
    e.preventDefault();
    e.stopPropagation();
    await updateDeck(deck.name, {
      main: deck.main,
      extra: deck.extra,
      side: deck.side,
      built: !deck.built,
      records: deck.records,
    });
  };

  const filterCount = Object.keys(filterCards).length + filterMissingCards.size;

  return (
    <div className="flex gap-6 items-start">
      <div className="flex-1 min-w-0 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-black">My Decks</h1>
          <p className="text-gray-400 text-sm mt-0.5">
            {visibleDecks.length !== formatDecks.length
              ? `${visibleDecks.length} of ${formatDecks.length} decks`
              : `${formatDecks.length} deck${formatDecks.length !== 1 ? "s" : ""}`}
            {format && ` · ${format.label}`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowFilterModal(true)}
            className={`px-3 py-2 rounded-md text-sm transition-colors border ${filterCount > 0 ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black hover:text-black"}`}
          >
            {filterCount > 0 ? `Cards (${filterCount})` : "Filter cards"}
          </button>
          <div className="flex border border-gray-300 rounded-md overflow-hidden">
            {[["all", "All"], ["complete", "Complete"], ["incomplete", "Incomplete"], ["unplayed", "Unplayed"], ["played", "Played"]].map(([val, label]) => (
              <button
                key={val}
                onClick={() => setCompletionFilter(val === "all" ? null : val)}
                className={`px-3 py-2 text-sm transition-colors ${(completionFilter ?? "all") === val ? "bg-black text-white" : "text-gray-600 hover:text-black"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {(() => {
            const hasRecords = formatDecks.some((d) => (d.records || []).length > 0);
            return (
              <button
                onClick={() => exportAllDecks(decks)}
                disabled={!hasRecords}
                className={`px-3 py-2 rounded-md text-sm transition-colors border ${hasRecords ? "border-gray-300 hover:border-black text-gray-600 hover:text-black" : "border-gray-100 text-gray-300 cursor-not-allowed"}`}
              >
                Export CSV
              </button>
            );
          })()}
          <button
            onClick={() => { setCreating(true); setCreateError(""); }}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            New Deck
          </button>
        </div>
      </div>

      {filterCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(filterCards).map(([name, count]) => (
            <span key={name} className="flex items-center gap-1.5 bg-gray-100 text-black text-xs px-2.5 py-1 rounded-full">
              {count > 1 && <span className="font-bold">×{count}</span>}
              {name}
              <button onClick={() => setFilterCards((f) => { const n = { ...f }; delete n[name]; return n; })} className="text-gray-400 hover:text-black leading-none">✕</button>
            </span>
          ))}
          {[...filterMissingCards].map((name) => (
            <span key={`m-${name}`} className="flex items-center gap-1.5 bg-red-50 text-red-700 text-xs px-2.5 py-1 rounded-full border border-red-200">
              missing: {name}
              <button onClick={() => setFilterMissingCards((s) => { const n = new Set(s); n.delete(name); return n; })} className="text-red-300 hover:text-red-700 leading-none">✕</button>
            </span>
          ))}
        </div>
      )}

      {creating && (
        <div className="space-y-1">
          <div className="flex gap-2">
            <input
              autoFocus
              type="text"
              placeholder="Deck name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") setCreating(false); }}
              className="border border-gray-300 rounded-md px-3 py-2 text-sm text-black placeholder-gray-400 focus:outline-none focus:border-black flex-1 bg-white"
            />
            <button onClick={handleCreate} className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-md text-sm transition-colors">Create</button>
            <button onClick={() => setCreating(false)} className="text-gray-400 hover:text-black px-3 py-2 text-sm transition-colors">Cancel</button>
          </div>
          {createError && <p className="text-red-500 text-xs">{createError}</p>}
        </div>
      )}

      {visibleDecks.length === 0 && !creating && (
        <p className="text-gray-400 text-sm">
          {filterCount > 0 || completionFilter
            ? "No decks match the current filters."
            : decks.length > 0
              ? `No decks for ${format?.label ?? "this format"}.`
              : <>No decks yet. Drop a .ydk file into the <code className="bg-gray-100 px-1 rounded">decks/</code> folder or create one here.</>}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleDecks.map((deck) => {
          const missing = countMissing(deck, byId, ownedCounts, deck.built ? {} : consumed);
          const previewCards = getPreviewCards(deck, byId, decks);
          const records = deck.records || [];
          const totalW = records.reduce((s, r) => s + r.wins, 0);
          const totalL = records.reduce((s, r) => s + r.losses, 0);
          const totalGames = totalW + totalL;
          const winRate = totalGames > 0 ? Math.round((totalW / totalGames) * 100) : null;
          return (
            <a
              key={deck.name}
              href={deck.format
                ? `/decks/${deck.format}/${encodeURIComponent(deck.name)}`
                : `/decks/${encodeURIComponent(deck.name)}`}
              onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); navigate(deck.format
                ? `/decks/${deck.format}/${encodeURIComponent(deck.name)}`
                : `/decks/${encodeURIComponent(deck.name)}`); }}
              className={`block border rounded-lg p-5 hover:border-black transition-colors cursor-pointer group bg-white no-underline ${deck.built ? "border-black" : "border-gray-200"}`}
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-semibold text-black group-hover:underline truncate">{deck.name}</h2>
                    {deck.built && (
                      <span className="text-xs bg-black text-white px-1.5 py-0.5 rounded shrink-0">Built</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Main: {deck.main.length} · Extra: {deck.extra.length} · Side: {deck.side.length}
                  </p>
                  {totalGames > 0 && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      {totalW}W–{totalL}L
                      {winRate !== null && <span className="ml-1 text-gray-300">({winRate}%)</span>}
                    </p>
                  )}
                  {missing !== null && missing > 0 && (
                    <p className="text-xs text-red-500 font-medium mt-1">{missing} missing</p>
                  )}
                  {missing === 0 && deck.main.length > 0 && (
                    <p className="text-xs text-green-600 font-medium mt-1">Complete</p>
                  )}
                </div>
                {previewCards.length > 0 && (
                  <div className="flex items-end shrink-0">
                    {previewCards.map((card, i) => (
                      <div
                        key={card.id}
                        className="rounded overflow-hidden border border-white shadow-sm shrink-0"
                        style={{ marginLeft: i === 0 ? 0 : -10, zIndex: i, width: 67 }}
                      >
                        <img
                          src={imageUrl(card.id)}
                          alt={card.name}
                          className="w-full block"
                          style={{ aspectRatio: "421/614", objectFit: "cover" }}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => toggleBuild(e, deck)}
                    className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                      deck.built
                        ? "border-black bg-black text-white hover:bg-gray-800"
                        : "border-gray-300 text-gray-600 hover:border-black hover:text-black"
                    }`}
                  >
                    {deck.built ? "Unbuild" : "Build"}
                  </button>
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyDeck(deck.name); }}
                    className="text-gray-300 hover:text-black text-xs transition-colors opacity-0 group-hover:opacity-100"
                  >
                    Copy
                  </button>
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (confirm(`Delete "${deck.name}"?`)) deleteDeck(deck.name); }}
                    className="text-gray-300 hover:text-red-500 text-xs transition-colors opacity-0 group-hover:opacity-100"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </a>
          );
        })}
      </div>
      </div>

      {showFilterModal && (
        <div className="w-72 shrink-0 sticky top-0 self-start max-h-screen border-l border-gray-200 bg-white flex flex-col overflow-hidden">
          <CardFilterModal
            cards={cards}
            format={format}
            filterCards={filterCards}
            onUpdate={setFilterCards}
            filterMissingCards={filterMissingCards}
            onUpdateMissing={setFilterMissingCards}
            onClose={() => setShowFilterModal(false)}
          />
        </div>
      )}
    </div>
  );
}
