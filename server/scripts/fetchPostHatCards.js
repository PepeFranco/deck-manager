#!/usr/bin/env node
// Fetches card data for post-HAT cards (released after the HAT cutoff) that are
// present in the collection, and merges them into the local cards.json.
// The main downloadCards.js filters these out by design (app is scoped to
// retro formats), but the Post-HAT collection view needs card art/data for
// the cards it owns. Run: node server/scripts/fetchPostHatCards.js

import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.join(__dirname, '../data/cards.json');
const COLLECTION_PATH = path.resolve(__dirname, '../../../ygo-collection/data/collection.json');

const HAT_CUTOFF = '2014-07-08';
const CHUNK_SIZE = 20;

function toIsoDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr.includes('-')) return dateStr;
  const [d, m, y] = dateStr.split('/');
  return `${y}-${m}-${d}`;
}

const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf-8'));
const existingNames = new Set(cards.map((c) => c.name.toLowerCase()));

const collection = JSON.parse(fs.readFileSync(COLLECTION_PATH, 'utf-8'));
const postHatNames = new Set();
for (const c of collection) {
  const iso = toIsoDate(c['Earliest Date']);
  if (iso && iso >= HAT_CUTOFF && c.Name && !existingNames.has(c.Name.toLowerCase())) {
    postHatNames.add(c.Name);
  }
}

const names = [...postHatNames];
console.log(`Found ${names.length} post-HAT card names in collection not yet in local DB.`);
if (names.length === 0) process.exit(0);

console.log('Fetching set release dates...');
const setsRes = await fetch('https://db.ygoprodeck.com/api/v7/cardsets.php');
if (!setsRes.ok) throw new Error(`Sets API error: ${setsRes.status}`);
const setsData = await setsRes.json();
const setDateByName = new Map();
for (const s of setsData) {
  if (s.set_name && s.tcg_date) setDateByName.set(s.set_name, s.tcg_date);
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const fetched = [];
const notFound = new Set(names.map((n) => n.toLowerCase()));

for (const batch of chunk(names, CHUNK_SIZE)) {
  const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes&name=${encodeURIComponent(batch.join('|'))}`;
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`Batch failed (${res.status}): ${batch.join(', ')}`);
    continue;
  }
  const data = await res.json();
  for (const c of data.data || []) {
    notFound.delete(c.name.toLowerCase());
    const misc = c.misc_info?.[0] || {};
    fetched.push({
      id: c.id,
      name: c.name,
      type: c.type,
      frameType: c.frameType,
      desc: c.desc,
      race: c.race,
      attribute: c.attribute,
      archetype: c.archetype,
      level: c.level,
      atk: c.atk,
      def: c.def,
      scale: c.scale,
      linkval: c.linkval,
      tcg_date: misc.tcg_date || null,
      sets: c.card_sets?.map((s) => ({
        code: s.set_code,
        name: s.set_name,
        date: setDateByName.get(s.set_name) || null,
        rarity: s.set_rarity,
      })) || [],
      card_images: c.card_images?.map((img) => ({
        image_url: img.image_url,
        image_url_small: img.image_url_small,
      })) || [],
    });
  }
  await new Promise((r) => setTimeout(r, 100));
}

if (notFound.size > 0) {
  console.warn(`Not found on YGOProDeck (${notFound.size}):`, [...notFound].join(', '));
}

const merged = [...cards, ...fetched];
fs.writeFileSync(CARDS_PATH, JSON.stringify(merged));
const sizeKB = Math.round(fs.statSync(CARDS_PATH).size / 1024);
console.log(`Added ${fetched.length} cards. cards.json now has ${merged.length} cards (${sizeKB} KB).`);
