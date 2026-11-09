// sources/netflix.js
// Netflix's official weekly US Top 10 (added 2026-11-09, John Yarosh).
//
// Why: the TMDB "trending" charts rank activity on TMDB's own site worldwide
// (page views, ratings, watchlists). That mixes theatrical releases, new
// digital rentals and international films, and has no real streaming signal.
// Netflix publishes its own Top 10 for every country, free, every Tuesday:
//   https://www.netflix.com/tudum/top10  (data files under /tudum/top10/data/)
// all-weeks-countries.tsv columns:
//   country_name, country_iso2, week, category (Films|TV), weekly_rank,
//   show_title, season_title, cumulative_weeks_in_top_10
// `week` is the week's last day (Netflix weeks run Monday to Sunday), so a
// Monday pull reads the week that ended eight days earlier until Netflix
// posts the next one on Tuesday.
//
// The file is about 33 MB (every country, every week since 2021). It is
// downloaded once per run and shared by both exports.

const URL = 'https://www.netflix.com/tudum/top10/data/all-weeks-countries.tsv';
const COUNTRY = 'US';

let cached = null;

async function loadUsLatestWeek() {
  if (cached) return cached;
  cached = (async () => {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 3000 * attempt));
      try {
        const res = await fetch(URL);
        if (!res.ok) throw new Error(`Netflix Top 10 download failed: ${res.status} ${res.statusText}`);
        const text = await res.text();
        const lines = text.split('\n');
        const header = lines[0].split('\t');
        const col = (name) => {
          const i = header.indexOf(name);
          if (i < 0) throw new Error(`Netflix Top 10: column "${name}" missing (format changed?)`);
          return i;
        };
        const c = {
          iso: col('country_iso2'), week: col('week'), cat: col('category'), rank: col('weekly_rank'),
          show: col('show_title'), season: col('season_title'), weeks: col('cumulative_weeks_in_top_10'),
        };
        const us = [];
        for (let i = 1; i < lines.length; i++) {
          const f = lines[i].split('\t');
          if (f[c.iso] === COUNTRY) us.push(f);
        }
        if (!us.length) throw new Error('Netflix Top 10: no US rows in the file');
        const latest = us.reduce((max, f) => (f[c.week] > max ? f[c.week] : max), '');
        const rows = us.filter((f) => f[c.week] === latest).map((f) => {
          const season = f[c.season] && f[c.season] !== 'N/A' ? f[c.season].trim() : null;
          return {
            category: f[c.cat],
            rank: Number(f[c.rank]),
            show: f[c.show].trim(),
            season,
            weeksInTop10: Number(f[c.weeks]) || null,
            weekEnding: latest,
          };
        });
        return rows;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  })();
  return cached;
}

// Films: title is the film's name.
export async function getNetflixTopFilms() {
  const rows = await loadUsLatestWeek();
  return rows
    .filter((r) => r.category === 'Films')
    .sort((a, b) => a.rank - b.rank)
    .map((r) => ({ rank: r.rank, title: r.show, show: r.show, weeksInTop10: r.weeksInTop10, weekEnding: r.weekEnding, kind: 'movie' }));
}

// TV: Netflix ranks seasons, so one show can hold several rows ("From:
// Season 1", "From: Season 2"). The title is Netflix's own season label when
// there is one, which keeps rows distinct for the duplicate check and for
// editor "basedOn" matching; `show` keeps the bare show name.
export async function getNetflixTopTV() {
  const rows = await loadUsLatestWeek();
  return rows
    .filter((r) => r.category === 'TV')
    .sort((a, b) => a.rank - b.rank)
    .map((r) => ({ rank: r.rank, title: r.season || r.show, show: r.show, weeksInTop10: r.weeksInTop10, weekEnding: r.weekEnding, kind: 'tv' }));
}
