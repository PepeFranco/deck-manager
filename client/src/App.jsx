import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import NavBar from "./components/NavBar";
import Search from "./pages/Search";
import Decks from "./pages/Decks";
import DeckBuilder from "./pages/DeckBuilder";
import Collection from "./pages/Collection";
import Buylist from "./pages/Buylist";
import Pool from "./pages/Pool";
import PostHat from "./pages/PostHat";
import HatOnly from "./pages/HatOnly";
import { useCollection } from "./hooks/useCollection";
import { useDecks } from "./hooks/useDecks";
import { useCardDb } from "./hooks/useCardDb";
import { useFormat } from "./hooks/useFormat";
import { OFFLINE } from "./lib/paths";
import OfflineData from "./offline/OfflineData";

export default function App() {
  const cardDb = useCardDb();
  const collectionState = useCollection();
  const deckState = useDecks();
  const formatState = useFormat();

  useEffect(() => {
    cardDb.fetchCards();
    deckState.fetchDecks();
    collectionState.fetchCollection();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden bg-white">
      <NavBar formatState={formatState} />
      <main className="flex-1 overflow-y-auto p-4 md:p-8">
        <Routes>
          <Route path="/" element={<Navigate to="/search" replace />} />
          <Route path="/search" element={<Search cardDb={cardDb} collectionState={collectionState} formatState={formatState} />} />
          <Route path="/decks" element={<Decks deckState={deckState} collectionState={collectionState} cardDb={cardDb} formatState={formatState} />} />
          <Route path="/decks/:name" element={<DeckBuilder deckState={deckState} collectionState={collectionState} cardDb={cardDb} formatState={formatState} />} />
          <Route path="/decks/:format/:name" element={<DeckBuilder deckState={deckState} collectionState={collectionState} cardDb={cardDb} formatState={formatState} />} />
          <Route path="/collection" element={<Collection collectionState={collectionState} formatState={formatState} cardDb={cardDb} />} />
          <Route path="/buylist" element={<Buylist deckState={deckState} collectionState={collectionState} cardDb={cardDb} formatState={formatState} />} />
          <Route path="/pool" element={<Pool deckState={deckState} cardDb={cardDb} collectionState={collectionState} formatState={formatState} />} />
          <Route path="/post-hat" element={<PostHat collectionState={collectionState} cardDb={cardDb} />} />
          {OFFLINE && <Route path="/offline-data" element={<OfflineData />} />}
          <Route path="/hat-only" element={<HatOnly collectionState={collectionState} cardDb={cardDb} />} />
        </Routes>
      </main>
    </div>
  );
}
