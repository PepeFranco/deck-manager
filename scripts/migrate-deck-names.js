/**
 * Strips author suffixes from deck names and writes them as notes.
 * Convention: "Deck Name - Author" or "Deck Name-Author"
 *
 * Run dry-run first to review:
 *   node scripts/migrate-deck-names.js
 *
 * Then apply:
 *   node scripts/migrate-deck-names.js --apply
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DECKS_DIR = path.join(__dirname, '..', 'decks');
const DRY_RUN = !process.argv.includes('--apply');

if (DRY_RUN) {
  console.log('DRY RUN — pass --apply to make changes\n');
}

function splitAuthor(name) {
  // Prefer " - " (space-dash-space) — split on first occurrence
  const sdIdx = name.indexOf(' - ');
  if (sdIdx !== -1) {
    return { newName: name.slice(0, sdIdx).trim(), author: name.slice(sdIdx + 3).trim() };
  }
  // Otherwise split on LAST plain "-"
  const dIdx = name.lastIndexOf('-');
  if (dIdx !== -1 && dIdx > 0 && dIdx < name.length - 1) {
    return { newName: name.slice(0, dIdx).trim(), author: name.slice(dIdx + 1).trim() };
  }
  return null;
}

function readMeta(filePath) {
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { return { built: false, records: [] }; }
}

function processDir(dir, formatLabel) {
  const entries = fs.readdirSync(dir);
  const ydkNames = new Set(entries.filter(f => f.endsWith('.ydk')).map(f => f.slice(0, -4)));

  // Build a map of new names to detect conflicts within this batch
  const planned = new Map(); // newName -> [originalName, ...]
  for (const name of ydkNames) {
    const split = splitAuthor(name);
    if (!split) continue;
    const { newName } = split;
    if (!planned.has(newName)) planned.set(newName, []);
    planned.get(newName).push(name);
  }

  for (const name of [...ydkNames].sort()) {
    const split = splitAuthor(name);
    if (!split) continue;

    const { newName, author } = split;
    const ydkPath = path.join(dir, `${name}.ydk`);
    const metaPath = path.join(dir, `${name}.meta.json`);
    const newYdkPath = path.join(dir, `${newName}.ydk`);
    const newMetaPath = path.join(dir, `${newName}.meta.json`);

    const otherClaimants = planned.get(newName).filter(n => n !== name);
    const conflictsWithExisting = ydkNames.has(newName) && newName !== name;
    const conflictsInBatch = otherClaimants.length > 0;

    const prefix = `[${formatLabel || 'root'}]`;

    if (conflictsWithExisting || conflictsInBatch) {
      console.log(`${prefix} SKIP (conflict) "${name}"  →  "${newName}"  (author: ${author})`);
      if (conflictsInBatch) {
        console.log(`         Conflicts with: ${otherClaimants.join(', ')}`);
      }
      continue;
    }

    console.log(`${prefix} "${name}"  →  "${newName}"  (notes: ${author})`);

    if (!DRY_RUN) {
      const meta = readMeta(metaPath);
      meta.notes = author;

      fs.renameSync(ydkPath, newYdkPath);
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
      fs.writeFileSync(newMetaPath, JSON.stringify(meta, null, 2));
    }
  }
}

// Root decks
processDir(DECKS_DIR, null);

// Format subdirectories
for (const entry of fs.readdirSync(DECKS_DIR)) {
  const fullPath = path.join(DECKS_DIR, entry);
  if (fs.statSync(fullPath).isDirectory()) {
    processDir(fullPath, entry);
  }
}

console.log(DRY_RUN ? '\nDone (dry run). Run with --apply to apply.' : '\nDone.');
