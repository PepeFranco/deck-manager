import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { OFFLINE } from "../lib/paths";
import { FORMATS } from "../data/formats";

const links = [
  { to: "/decks", label: "Decks" },
  { to: "/buylist", label: "Buylist" },
  { to: "/pool", label: "Cardpool" },
  { to: "/collection", label: "Collection" },
  { to: "/post-hat", label: "Post-HAT" },
  { to: "/hat-only", label: "HAT-Only" },
  { to: "/search", label: "Card Search" },
  ...(OFFLINE ? [{ to: "/offline-data", label: "Offline data" }] : []),
];

export default function NavBar({ formatState }) {
  const { format, formatId, setFormat } = formatState;
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleFormatChange = (id) => {
    setFormat(id);
    navigate("/decks");
  };

  return (
    // Phones get a top bar with a collapsible menu; md and up keep the sidebar.
    <nav className="shrink-0 bg-white border-b md:border-b-0 md:border-r border-gray-200 md:w-48 flex flex-col px-4 md:py-8">
      <div className="flex items-end gap-3 py-3 md:block md:py-0 md:mb-6 md:px-2">
        <div className="flex-1">
        <p className="text-xs text-gray-400 mb-1">Format</p>
        <select
          value={formatId}
          onChange={(e) => handleFormatChange(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm text-black focus:outline-none focus:border-black bg-white font-medium"
        >
          {FORMATS.map((f) => (
            <option key={f.id} value={f.id}>{f.label}</option>
          ))}
        </select>
        </div>
        <button
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          className="md:hidden border border-gray-300 rounded-md px-3 py-1.5 text-sm text-black"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
      </div>

      <div className={`${menuOpen ? "flex" : "hidden"} md:flex flex-col gap-1 pb-3 md:pb-0`}>
      {links.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            `px-2 py-2 rounded text-sm transition-colors ${
              isActive
                ? "bg-black text-white font-medium"
                : "text-gray-500 hover:text-black hover:bg-gray-100"
            }`
          }
        >
          {label}
        </NavLink>
      ))}
      </div>
    </nav>
  );
}
