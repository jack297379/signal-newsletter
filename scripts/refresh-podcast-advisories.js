// scripts/refresh-podcast-advisories.js
// Adds Apple's Explicit/Clean podcast flags to an already-pulled week
// (output/YYYY-MM-DD.json) in place. Ranks and names are untouched.
// Added 2026-12-08 with the podcast "why" lines.
//
// Usage: node scripts/refresh-podcast-advisories.js 2026-12-07
import { readFileSync, writeFileSync } from 'fs';
import { addPodcastAdvisories } from '../sources/podcasts.js';

const week = process.argv[2];
if (!week) { console.error('Usage: node scripts/refresh-podcast-advisories.js YYYY-MM-DD'); process.exit(1); }
const path = `./output/${week}.json`;
const data = JSON.parse(readFileSync(path, 'utf8'));
const notes = [];
await addPodcastAdvisories(data.podcasts || [], notes);
notes.forEach((n) => console.warn(n));
for (const p of data.podcasts || []) console.log(`#${p.rank} ${p.name}: ${p.advisory ?? 'none'}`);
writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
console.log(`Updated ${path}`);
