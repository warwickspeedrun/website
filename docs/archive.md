# Maintaining run archive
Each edition has:
- a stable ID e.g. `2026`, `2021-summer` etc
- JSON under `data/archive/`
- Markdown under `content/archive/`

## Import schedule

For an edition, download the public schedule as documented by [Oengus](https://docs.oengus.io/api/v2/api-docs):

```sh
curl -fsSL 'https://oengus.io/api/v2/marathons/WASD2026/schedules/for-slug/wasd2026' -o /tmp/wasd-2026-schedule.json
```
(or save using dev tools).

The importer expects specifically the v2 schedule object w/ `lines`

```sh
node scripts/archive.cjs import-oengus 2026 /tmp/wasd-2026-schedule.json > /tmp/wasd-2026-candidate.json
```

Review the candidate & any warnings before overwriting current data:
```sh
cp /tmp/wasd-2026-candidate.json data/archive/2026.json
npm run archive:check
```

The importer:
- Skips setup blocks
- Preserves runner display names
- Uses Oengus ID as a stable ID
- Import entries in the *scheduled* order (rather than *completed* order)
- Entries are preserved in existing order on re-import w/ new entries appended
- Don't commit raw schedule JSON (lol)

## Match recordings
Get an edition's playlist URL from <https://www.youtube.com/@WarwickSpeedrun/playlists>

```sh
yt-dlp --flat-playlist --dump-single-json 'https://www.youtube.com/playlist?list=PLAYLIST_ID' > /tmp/wasd-2026-vods.json
```

Review playlist against edition data, copy URLs into `vod` and set `status` as appropriate.

Titles & descriptions often contain final times, runner names, commentators etc.

## Data format
Edition meta:
- `id`
- `title`
- `starts_on` & `ends_on` (calendar dates)
- `venue`
- `charity`
- `sources` (`{label, url}` array)
- `raised_pence`: fundraising total for that year (sourced from e.g. Tiltify)

Example run:

```json
{
  "id": "oengus-420",
  "unlisted": false,
  "game": "Walking underground underground underground",
  "category": "I have fallen down in this mountain%",
  "runners": ["I am down"],
  "commentators": ["Froggit"],
  "platform": "Underground",
  "estimate": "00:17:19",
  "final_time": "00:17:19",
  "status": "completed",
  "vod": "https://www.youtube.com/watch?v=yRkkERLPzaI",
  "notes": "Walking underground underground underground"
}
```

Notes:
- DO NOT USE VOD DURATION AS FINAL RUN TIME (or I *will* find you.)
- Use stable links NOT redirects (or, again, I *will* find you.)
- `null` can be used as needed; `runners` & `commentators` instead use `[]`
- Times are `HH:MM:SS.mmm`
- `status`: `scheduled`, `completed`, `cancelled` or `unknown`. Undecided whether to keep this because ideally only completed runs end up here. But e.g. could be used for editions to take place, and e.g. to record the existence of the lost Binding of Isaac run from 2017...
- Run URLs are `/archive/<edition>/#<edition>-<run-id>`
- `npm run check` prior to committing pls (or, once again, I *will* find you.)
- For older events, unfortunately, it's down in the trenches of manual recovery because not all the data is readily available/exportable (although Owen's doc made some of this considerably easier :3). Some commentator data is missing because of this, not all are identifiable - some can be picked up from the stream graphics, some are introduced by name at the start, some you kinda just have to go "oh wait I recognise that person, they did X run in Y year" and populate that way. Luckily, the overwhelming majority of that is done, woo! ~~Also I wouldn't bother tryna frame sample each of the VODs and OCR because the stream graphics weren't stable enough year-on-year for this, plus YT got very angy with ratelimits and tried to find me~~
- (I won't actually come and find you, just please take care of my precious pls thanks)

## Historical incentive recordings

Catalogued somewhat is `data/incentive-recordings.json`. Not complete by any stretch of the imagination. Missing gaps are largely run-specific incentives.

## Archive presentation

Runs with `unlisted` field as `true` have their cards omitted from the main archive, and runner names, commentator names etc are appropriately hidden from the filters, search etc. They are still visible by visiting the specific edition's page - effectively the same behaviour as unlisting on YouTube itself, where the run VOD can only be found in the specific edition's playlist when unlisted. For the sake of consistency, homepage stat numbers remain the same as if the run *were* to be listed, so the high-level stats on e.g. total number of runs doesn't drift from the true number.

The archive landing & edition pages are rendered based on their JSON data. Search and filters run locally - JS is only required for this.

YT thumbnails are lazy-loaded first-party - `npm run archive:thumbnails` populates missing ones into `assets/thumbnails` prior to build/serve (not to be committed). Zola generates responsive 320/640px webp thumbnails capped to source width in `static/processed_images`.

`cover` and `logo` specify artwork for a given edition.

Game and runner stats are counted based on... *deep breath* unique, case-insensitive, diacritic-insensitive, unicode-normalised names.

However, it's worth noting that this data should be normalised - people update their aliases over time (preferable to use the latest known one), and it's preferable to avoid having `Wii U`, `Wii U (VC)`, `Wii U [VC]`, `WiiU, Dolphin`, `WiiUVC` all listed as separate platforms (*sigh*). If you see a `*` in a platform name, e.g. `N64*`, this means emulated.

`data/archive-highlight.json` features runs - pick interesting, whacky, classic, niche, whatever kinda runs to put up, it's a nice way to not let some of the crazy & cool stuff get lost to time. Records refer to edition & run IDs.

## Finding runs and accessibility checks

The catalogue can be searched by text, and/or filtered by edition, platform, game, runner, commentator. Filters normalise case etc. Filters are logical AND, and are encoded in the URL, e.g. `/archive/?game=celeste#all-runs` (handy for bookmarking!).

"I'm feelin' speedy" is my take for WASD on Google's "I'm Feeling Lucky" ~~yeah I'm probably more proud of that one than I should be but so what~~ - press it and boom, random VOD!

Design notes for accessibility:
- Headings, links, event info, recordings all work w/o JavaScript
- Thumbnails are for decorative purposes
- Watch links are descriptive
- Video players aren't embedded, no autoplay etc
- Keyboard users can skip navbar, use native controls, and reach recording & permalinks
- Result count is announced via status region
- Gallery and compact layouts preserve DOM order & reflow at narrow widths
- Motion prefs are respected (smooth scrolling off/on)
- Should comply with WCAG 2.2 AA, can also be used in reader view. Still further looking into this needed to ensure compliance, but good progress so far. Small bits of extra evaluation using e.g. Lighthouse also helped refine various bits - now reports a perfect score *however* not everything is automated.
- Not strictly within the scope of the website, however there are limitations on the accessibility of some of the old VODs (captions, descriptions etc. Even just audio levels need more consistent focus - many old VODs are remarkably quiet)

## Commentary credits
```
"commentators": [
  "Name1",
  "Name2",
  "??"
]
```

`[]` means no identified commentators (unknown or not), `??` represents an unidentified commentator.

## Statistics

`npm run sync` generates `data/archive-statistics.json` from archive data, and is gitignored like other generated bits. Step is run by `npm run serve`.

## Navigation and styling

Recording links (incl. highlights and extras), external schedules and playlist/channel links open in a new tab with `noopener noreferrer` - behaviour is included in their accessible name. Internal archive links and fragments stay in the current tab.

The main catalogue has native edition jump links that follow active filters. Without JavaScript all editions are shown and recording links remain usable.

Archive pages use the normal site container, typography, Bootstrap theme colours, shared `.button` styling and the same offset shadow as `.backing`.

Cards retain a smaller corner radius for thumbnail alignment. Explicit focus outlines, 44px control heights and reduced-motion handling are retained.

The statistics page puts participation and the games first, with chronological fundraising totals later.

IMO, don't rank runners or individual runs by money raised: donation milestones are historical event information, not a measure of a runner's contribution - a multitude of factors in & outside a runner's control can influence how much is raised during the course of their run, and ultimately we want to encourage participation.
