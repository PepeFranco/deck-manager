// Wires the offline build together: /api requests are answered in the browser
// from IndexedDB, and the service worker keeps the app and card images
// available without a connection.
import { createApi } from "./api";
import { idbGet, idbSet } from "./db";

const api = createApi({
  load: async () => {
    const [cards, collection, decks] = await Promise.all(["cards", "collection", "decks"].map(idbGet));
    return { cards: cards || [], collection: collection || [], decks: decks || [] };
  },
  save: (key, value) => idbSet({ [key]: value }),
});

export function installOffline() {
  const networkFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, window.location.href);
    if (url.origin === window.location.origin && url.pathname.startsWith("/api/")) {
      const method = (init.method || (typeof input === "string" ? "GET" : input.method) || "GET").toUpperCase();
      const body = typeof init.body === "string" && init.body ? JSON.parse(init.body) : {};
      return api.handle(method, url, body);
    }
    return networkFetch(input, init);
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => {
      console.error("Service worker registration failed", err);
    });
  }
}
