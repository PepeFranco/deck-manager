// Downloads the published data (decks, collection, cards) and every card image
// onto this device. Published by scripts/deploy-offline.mjs.
import { idbSet } from "./db";

const BASE = import.meta.env.BASE_URL;
export const IMAGE_CACHE = "card-images"; // must match public-offline/sw.js
const CONCURRENCY = 8;

export async function fetchRemoteVersion() {
  const res = await fetch(`${BASE}data/version.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function clearImages() {
  await caches.delete(IMAGE_CACHE);
}

// onProgress({ phase: "data" | "images" | "saving", done, total })
// Resolves to { failed } — images that couldn't be fetched; running it again
// only fetches what's still missing.
export async function downloadAll(onProgress) {
  if (navigator.storage?.persist) await navigator.storage.persist().catch(() => {});

  onProgress({ phase: "data" });
  const res = await fetch(`${BASE}data/data.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Couldn't download the data (HTTP ${res.status}).`);
  const data = await res.json();

  // Images first, so the saved data never refers to art that isn't here yet.
  const cache = await caches.open(IMAGE_CACHE);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const todo = data.images.filter((file) => !have.has(`${BASE}images/${file}`));
  const total = data.images.length;
  let done = total - todo.length;
  let failed = 0;
  let next = 0;
  onProgress({ phase: "images", done, total });

  const worker = async () => {
    while (next < todo.length) {
      const url = `${BASE}images/${todo[next++]}`;
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok) await cache.put(url, r);
        else failed++;
      } catch {
        failed++;
      }
      done++;
      onProgress({ phase: "images", done, total });
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  onProgress({ phase: "saving" });
  await idbSet({
    cards: data.cards,
    collection: data.collection,
    decks: data.decks,
    meta: {
      exportedAt: data.exportedAt,
      downloadedAt: new Date().toISOString(),
      decks: data.decks.length,
      collection: data.collection.length,
      images: total - failed,
      imagesFailed: failed,
    },
  });
  return { failed };
}
