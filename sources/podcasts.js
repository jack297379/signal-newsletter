// sources/podcasts.js
// Uses Apple's public "Top Podcasts" chart feed — same free, unauthenticated
// pattern as the Apple Music/Games/Apps sources. Replaces the earlier attempt
// to scrape Spotify's byspotify.com charts page: that page is a JS-rendered
// React app, so a plain fetch only returns the empty pre-render shell — cheerio
// could never find real chart rows there, which is why it always came back
// empty without ever throwing an error.

import { fetchJsonWithRetry } from './http.js';

const YOUTH_KEYWORDS = [
  'teen', 'youth', 'parent', 'family', 'gen z', 'college', 'gaming',
  'comedy', 'pop culture', 'relationship', 'faith', 'christian', 'sports',
];

export async function getPodcastCandidates() {
  const url = 'https://rss.marketingtools.apple.com/api/v2/us/podcasts/top/20/podcasts.json';
  // Retries transient 5xx - a one-off 504 Gateway Time-out from this feed
  // blanked the whole Podcast section on 2026-09-03.
  const data = await fetchJsonWithRetry(url, { label: 'Apple podcast charts feed' });
  const entries = data?.feed?.results || [];
  const rows = entries.map((show, i) => {
    const genreNames = (show.genres || []).map((g) => g.name).join(' ');
    const description = `${show.name} ${show.artistName} ${genreNames}`.toLowerCase();
    const flagged = YOUTH_KEYWORDS.some((kw) => description.includes(kw));
    return { rank: i + 1, id: show.id, name: show.name, url: show.url, flagged };
  });
  await addPodcastAdvisories(rows);
  return rows;
}

// Apple's show-level Explicit/Clean flag (added 2026-12-08, John Yarosh).
// The publisher sets it and it covers language only, not themes: e.g. a
// true-crime show can be "Clean". `advisory` keeps Apple's value; `rating` is
// set only for Explicit so the existing chip logic tags it like a song.
// A failed lookup leaves both unset (never guessed).
export async function addPodcastAdvisories(rows, notes = []) {
  const ids = rows.map((r) => r.id).filter(Boolean);
  if (!ids.length) return rows;
  try {
    const data = await fetchJsonWithRetry(`https://itunes.apple.com/lookup?id=${ids.join(',')}`, { label: 'Apple podcast lookup' });
    const byId = new Map((data?.results || []).map((r) => [String(r.collectionId), r]));
    for (const row of rows) {
      const hit = byId.get(String(row.id));
      const adv = hit?.contentAdvisoryRating || null;
      row.advisory = adv === 'Explicit' || adv === 'Clean' ? adv : null;
      if (row.advisory === 'Explicit') row.rating = 'Explicit';
      else delete row.rating;
    }
  } catch (err) {
    notes.push(`Podcast advisories: lookup failed (${err.message}); no Explicit/Clean flags this week.`);
  }
  return rows;
}
