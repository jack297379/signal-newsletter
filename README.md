# Signal — Weekly Data Aggregation Script

Automates the weekly data pull for Word of Life Fellowship's Signal newsletter —
a youth-culture briefing covering movies/TV, music, gaming, podcasts, and
social trends. Replaces the manual Gemini-prompt workflow used during the
pilot.

## Status: tested against live APIs, in active weekly use

This is not a prototype — it has produced multiple real weekly issues against
live data, with real bugs found and fixed along the way (see "Design notes"
below). All 10 sources are currently working correctly:

- **TMDB** (movies/TV trending), **Apple Music**, **Christian Songs**
  (Billboard, with a PopVortex fallback), **Steam** (official weekly Top Sellers
  chart, storefront feed as fallback), **Apple App Store**
  (games + all-apps charts), **YouTube** (trending), **Apple Podcasts**,
  **Reddit** (r/teenagers, r/GenZ, r/TikTokCringe)

A **Data QA pass** (`qa.js`) runs automatically before the draft is built,
flagging duplicate entries and known parsing-artifact patterns even on
sources that reported success — this has caught real bugs (see below) that
a simple pass/fail check would have missed.

## Setup

```bash
npm install
cp .env.example .env
```

Then fill in `.env` with two free API keys:
1. **TMDB** — themoviedb.org → Settings → API (instant approval) — use the
   **v3 API Key**, not the longer v4 Read Access Token.
2. **YouTube Data API v3** — console.cloud.google.com → enable the API →
   create an API key (restrict it to YouTube Data API v3; "Public data",
   not "User data")

No key needed for Billboard/PopVortex, Steam, Apple (Music/Games/Apps/Podcasts),
or Reddit — all use public endpoints with no authentication required.

## Run it

**Step 1 — pull the data:**
```bash
npm start
```
Pulls all 10 sources, runs the Data QA pass, and writes `output/YYYY-MM-DD.md`
with a per-source success/failure summary printed to the console. Open the
draft — it starts with a **Data QA** section, then the real pulled data, then
three sections marked `> EDITOR:` for the human editor to complete (a social
trend write-up, five podcast picks with one-line descriptions, and a
one-sentence ministry angle tying a cultural moment to youth ministry).

**Step 2 — generate the branded HTML** once the editor's copy is locked in:
edit `build-branded.js` with this week's real data plus the editor's picks,
then:
```bash
node build-branded.js
```
`template/build-html.js` is a real code template (not a generative design
tool) that renders a WOL Fellowship–branded HTML email — numbered section
badges, italic subheads, styled callouts for the editor's picks. It has a
structural guardrail: it throws an error if a podcast pick doesn't exactly
match a real entry in that week's chart, so a fabricated pick can't
accidentally get rendered.

## Design notes — real bugs found and fixed, not just design choices

**Apple Music** replaced an earlier Spotify-based design. Spotify's
Client Credentials OAuth flow can no longer read Spotify-owned editorial
playlists (a November 2024 platform policy change restricts this for apps in
Development Mode) — no `.env` value fixes this, it's a Spotify-side
restriction. Apple's public Top Songs RSS feed is free, unauthenticated, and
was already the most reliable source in every prior test.

**Podcast charts** replaced an earlier attempt to scrape byspotify.com's
chart page. That page is a JS-rendered React app — a plain `fetch` only
returns the empty pre-render shell, so the scraper silently returned zero
results without ever throwing an error. Apple's official Top Podcasts JSON
feed (`rss.marketingtools.apple.com`) replaced it — free, unauthenticated,
same reliable pattern as the other Apple sources.

**Billboard Christian Songs** had a real parsing bug: the artist field was
briefly picking up chart-movement badges ("RE-ENTRY", "NEW") instead of the
real artist name, because those badges share the same CSS class as the rank
number on rows with a movement badge. Fixed by matching the artist span's
unique class combination instead of its position in the row.

**Steam** had duplicate entries in its own API response (not a scraping bug —
confirmed via direct API inspection that Steam's `featuredcategories`
endpoint returns literal duplicate item IDs for some entries). Deduped
client-side by ID.

**Reddit** went through two full rebuilds. The original OAuth (Client
Credentials) design got stuck on Reddit's app-creation form silently failing —
root cause was Reddit closing self-serve OAuth app registration in November
2025 in favor of an approval-request process (the "Responsible Builder
Policy"), not an account-karma issue as first suspected. Rebuilt on Reddit's
public Atom RSS feeds (`/r/<sub>/.rss`) instead — no auth, no app, no
approval needed. RSS lacks a "stickied" flag the old API had, so
chart-position mod/announcement posts are filtered by post age instead (a
structural proxy, not phrase-guessing) — confirmed real pinned posts were
dated months to years old while genuine content was 1-2 days old. A shared
keyword/content-safety filter (`sources/content-safety.js`) screens both
Reddit and its fallback, though this is explicitly a first-pass net, not a
substitute for the editor's review of every pick before publishing.

**YouTube comment fallback** (`sources/youtube-comments.js`): if Reddit fails
or is rate-limited, the pipeline automatically falls back to mining top
comments on the YouTube trending videos already pulled that run — reuses the
existing YouTube API key, adds no new credentials or failure points. Not a
like-for-like replacement for Reddit's discussion threads, but a genuine
"what are real people saying" signal tied directly to content already in the
newsletter. Has its own quality filters (rejects spam/promotional comments
and blank-line-padded troll comments) on top of the shared content-safety
screen.

## Known limitations

- **Reddit's RSS feed rate-limits** on rapid repeated requests, though it
  recovers within roughly a minute and is a non-issue at the actual once-a-week
  production cadence. The YouTube comment fallback covers any week it doesn't.
- The keyword/content-safety filter is a first-pass screen, not a complete
  solution — some categories of inappropriate content (e.g. a disturbing
  personal anecdote) share no vocabulary with anything keyword-blockable.
  The editor reviews every Social Pulse candidate before publishing, by
  design, and this will always be necessary regardless of how the filter
  list grows.
- Billboard and the Apple podcast feed are the two "scrapes a real page"
  sources most likely to need selector maintenance if either site's HTML
  structure changes — TMDB/YouTube/Steam/Apple RSS are official APIs and
  shouldn't break the same way.

## If a source fails

`run.js` is built so one failing source doesn't crash the whole run — it's
caught, logged to the console, and surfaced in the draft's Agent Notes
section so the editor knows to check that section manually.

## Next steps

- Register Signal as a formally-tracked project (pending an internal
  decision on which division/team owns it)
- Add a cron job to run this automatically every Monday
- Point the output at wherever the editor actually works from (email, shared
  doc, etc.)

## Changes 2026-09-03 (first live run since 2026-08-05)

- **Reddit was failing from Node but not from curl.** Same IP, same
  User-Agent, 8 seconds apart: curl got 200, Node's built-in `fetch()` got
  429 / 403 "Blocked". undici's default cross-origin headers
  (`sec-fetch-mode`, `accept-language: *`) trip Reddit's bot screen.
  `sources/reddit.js` now uses `fetchTextMinimal` (raw `https` module,
  sends only the headers it is given) from `sources/http.js`. Also added one
  65-second backoff retry for subreddits that come back 429/403, since the
  limit is per-IP and clears in about a minute.
- **Steam switched to the official weekly Top Sellers chart**
  (`IStoreTopSellersService/GetWeeklyTopSellers`), the same JSON the public
  chart page renders from. It returns 20 real games with an item type. The
  old `featuredcategories` storefront feed is kept as the fallback. Both
  paths now filter hardware SKUs (Steam Deck/Machine/Controller/Frame),
  DLC/"Supporter Edition" rows (type != 0), and duplicate ids. The draft
  labels which source produced the list.
- **Transient 5xx retries** for the no-auth JSON feeds (Apple Music/Games/
  Apps, Apple Podcasts, Steam) via `fetchJsonWithRetry` in `sources/http.js`.
  Prompted by a one-off 504 from Apple's podcast feed that blanked the
  Podcast section. 404/403/400 are not retried.
- **Content-safety filter widened** (`sources/content-safety.js`): strong
  profanity, slurs, and sexual-exploitation/abuse vocabulary. Prompted by a
  YouTube comment containing "FUCKING" and an r/teenagers title about AI
  child pornography both reaching the editor's candidate list.
- **Reddit candidate quality:** explicit `[mod]`/`[meta]`/megathread titles
  are dropped regardless of age, and titles with fewer than 15
  letters/digits (emoji-only, "DAWG WHAT") are dropped.
- **Template:** unreleased titles with no TMDB vote render as
  "not yet rated" instead of "Score: n/a".
- Still deliberately human-only: the Social Pulse pick, the five podcast
  blurbs, and the Ministry Angle sentence.
- **Politics filter** (later the same day, editorial rule from John Yarosh:
  "Absolutely no politics"): candidate titles/comments mentioning partisan
  figures, parties, elections, government bodies, or hot-button policy
  topics are dropped before the editor sees them. Deliberately broad.


## Changes 2026-10-09 (v2 format: youth leaders and parents)

Decided by John Yarosh 2026-10-09, starting with the first Pardot pilot issue (2026-10-13).

- **One email for youth leaders and parents.** Masthead subtitle is now "A weekly culture briefing for youth leaders and parents"; intro line speaks to home and youth group. Word of Life voice, no byline.
- **New lead sections.** 01 Talk About It (one real chart or Social Pulse item: what it is, why it matters, two questions for home, two for youth group, a Scripture reference) and 02 Heads Up (0 to 2 chart items for parents). Both are guardrailed: `buildBrandedHtml` throws if `basedOn` is not in the week's pull.
- **Content flags (`sources/ratings.js`, new).** Publisher ratings only, never inferred: TMDB US movie certification and TV rating, iTunes lookup age rating and advisories for apps and games, Steam ESRB rating and descriptors. Titles with crude language get a "Crude title" flag; charts are shown as is. Ids are now kept on TMDB, Apple and Steam rows for the lookups. Failures go to Agent Notes and never fail the run.
- **No politics in charts.** Rows matching the politics filter are hidden in the email (published rank numbers kept) and listed in Agent Notes for the editor.
- **Charts trimmed to top 5 in the email** (`CHART_DEPTH`); the markdown draft keeps the full lists. Podcasts stay editor-picked from the Top 20, names only (a raw top 5 is mostly news and political talk).
- **Optional sections.** Trend Watch (Social Pulse pick) renders only when set; a feedback-survey box renders when `surveyUrl` is set.
- Known gap: the iTunes Top Songs feed returned every song as `notExplicit` on 2026-10-09, so songs get no Explicit tag. Apple's newer Apple Music feed carries the flag but is a different chart; switching is an open editorial decision.

## Changes 2026-10-12 (issue 1)

- **No em dashes in the email.** The masthead subtitle now separates the date with a middle dot ("youth leaders and parents · October 12, 2026"), the `<title>` uses a colon, the intro line uses a comma, and a missing chart score shows "n/a". Word of Life copy rules ban em dashes in deliverables; the earlier check missed them because they were HTML entities (`&mdash;`). En dashes in chart labels are unchanged.
- **Footer address** is 4230 Glendale Road, Pottersville, NY 12860 (USPS retired 4200).

## Changes 2026-10-14 (pilot feedback from issue 1)

- **Listen links.** Song titles (Apple Music and Christian Songs) and podcast picks are now links, so readers can quickly check a track or show for explicit content. Apple Music rows link to the song by id; Billboard rows link to an Apple Music search for title and artist; podcasts link to the show page (the source now keeps the Apple id and url) or fall back to an Apple Podcasts search.
- **Title tidy.** All-caps multi-word movie and TV titles whose words are all 4+ letters display in title case ("LINK CLICK" becomes "Link Click"), after a reader took it for a broken link. Display only; editor picks still match the raw chart title. Short words and acronyms (FBI, WWE RAW) are left alone.

## Changes 2026-10-26 (issue 3)

- **"Why We Share This" footer.** Every issue now ends with Scott Foreman's statement (from his issue 2 survey response): the titles named are for awareness, not an endorsement by Word of Life Fellowship. It sits above the gray footer, in `WHY_WE_SHARE_THIS` in `template/build-html.js`. The Pardot template "The Signal - Weekly" carries the same block.
- **Content filter gaps.** The profanity pattern dropped its trailing word boundary so compounds ("...offening") are caught, and it now requires the "c" so "Fukushima" is not blocked. "Hasan Piker" added to the political names. Both leaked into the 2026-10-26 Reddit candidates.

## Changes 2026-11-02 (issue 4: new hero)

- **Hero redesign (Claude Design direction 2b).** The masthead is now a publication masthead: logo with "Issue N / date" on the top row, a 60px "The Signal" wordmark between hairlines, the tagline, and a "This Week" hook. A faint waveform watermark (`template/assets/signal-bg-wave.png`, hosted in Pardot Files as "The Signal hero wave", id 354909) sits behind the band; Outlook desktop and images-off clients show solid `#004f68`. The CYA attribution line moved to its own darker strip under the band (still off).
- **New editor fields.** `issue` (masthead issue number) and `teaser` (the hero hook, a condensed take on the Talk About It headline so it does not repeat word for word; falls back to the headline).
- **Masthead date is the send date.** It shows the Tuesday the issue goes out (pull date plus one day), not the Monday pull date (John Yarosh).
- **Logo path fix.** `WOL_LOGO_PATH` (base64 preview only) points at the vault under the current macOS account.

## Changes 2026-11-09 (issue 5)

- **Content filter gaps.** Bare "ass" (and compounds like "deadass", "badass") and "damn" / "goddamn" are now blocked in Social Pulse candidates. Three r/teenagers and r/TikTokCringe titles with them reached the 2026-11-09 candidate list. Word boundaries keep "class", "assume" and "assassin" safe.
- **Netflix US Top 10 (new source).** `sources/netflix.js` reads Netflix's official weekly Top 10 file (`netflix.com/tudum/top10/data/all-weeks-countries.tsv`, about 33 MB, every country) and keeps the latest US week: top 10 movies and top 10 shows (TV rows use Netflix's season label, e.g. "From: Season 2"). Netflix posts each Tuesday for the week ending the Sunday before, so a Monday pull shows the week ending eight days earlier; the email says "week ending ...". Ratings come from TMDB, but only when an exact-title match is listed as streaming on Netflix US, so a same-named film cannot lend its rating; no match shows "Not rated". The email shows the top 5 of each, first in What Teens Are Watching, with how many weeks each title has been in the Top 10. Editor picks (`basedOn`) can point at Netflix rows.
- **TMDB charts relabeled.** "Trending This Week" became "Most Talked-About on TMDB (Worldwide)". TMDB's trending list ranks activity on TMDB's own site worldwide, so it mixes theatrical, new rent/buy and international releases; it is not box office or a streaming chart (question from John Yarosh, 2026-11-09).

## Changes 2026-11-16 (issue 6)

- **First live Netflix pull.** Netflix Films and Netflix TV came back clean in the Monday run (week ending 2026-11-08).
- **Content filter gap.** The politics pattern matched only "government" and "administration", so an r/teenagers title about "national governments" reached the candidates. Both now match their plurals.
- **Watching section grouped by type (John Yarosh).** Order is now TMDB movies, Netflix movies, TMDB TV, Netflix TV, then YouTube. The Netflix headings say "Top 5" (from `CHART_DEPTH`) instead of "Top 10", since the email shows five rows.
- **Netflix removed (John Yarosh, same day).** John did not like how the Netflix charts looked, and one service's chart did not give the overview he wanted. `sources/netflix.js`, the Netflix rating lookup in `sources/ratings.js`, and both Netflix charts in the email and the `.md` draft are gone; the run no longer downloads the Netflix file. The Watching section is back to TMDB movies, TMDB TV, YouTube, and the TMDB "Most Talked-About (Worldwide)" labels stay. To bring it back, start from commit 868bf93.

## Changes 2026-11-24 (issue 7)

- **Off-chart Heads Up items.** A Heads Up item can set `offChart: true` with a required `where` label (and optional `rating`) for a title that cannot appear on our charts. First use: Grand Theft Auto VI, which is console-only, so it never shows on the Steam chart (PC sales). Every other item still must match a chart row exactly.

## Changes 2026-12-02

- **Slang Check section (John Yarosh).** Optional section after Heads Up: 1 to 3 Gen Alpha / Gen Z terms with a plain meaning and a source link, from editor.json `slang` (`term`, optional `sayIt`, `meaning`, `source: { label, url }`; optional `slangIntro`). The template refuses to render a term without a meaning and a source. When present it is section 03 and the charts and later sections renumber themselves (charts 04 to 06); issues without it render as before. The `.md` draft has an editor prompt for it.
- **Slang Check labels (John Yarosh, same day).** Terms with a mature or hurtful meaning are allowed with a plain, non-graphic definition and `label` "Mature meaning" or "Can be hurtful" (shown as a dark chip next to the term; any other label refuses to render). At most one labeled term per issue; slurs themselves stay out.

## Changes 2026-12-08 (issue 9)

- **Podcast picks get a "why" line (John Yarosh).** `podcastPicks` entries may be `{ name, why }`; the why line renders under the show name. Optional `podcastIntro` renders above the picks (how they were chosen). Plain string picks still render names only.
- **Apple Explicit/Clean flag for podcasts.** `sources/podcasts.js` now looks up each chart show (`advisory`: Clean, Explicit or null). Explicit shows get the same chip songs get. The flag is set by the publisher and covers language only, not topics. `node scripts/refresh-podcast-advisories.js YYYY-MM-DD` adds it to an older pull.
