# Templates
Templates use Tera 2 - fairly different to Tera 1 so check docs if confused.

- `index.html`: homepage from `parts/home/` (hero, about, event and what's on)
- `guide.html`: guides index and guide pages; `runner.html` is an extension of this since multiple parts
- `parts/head.html`, `parts/footer.html` and `parts/timeline.html`: shared across pages
- `components/navigation.html`: navbar variants
- `components/svgs.html`: stopwatch and Bootstrap icon components
- `components/images.html`: responsive images
- `components/md.html`: `md` page content/html frag rendering

Text preferably to be edited via `content/`; use `data/event.json` for event dates etc. `e` aliases `config.extra` for use in templates.

## Event generation

- Edit `data/event.json`
- Run `npm run event`: generates marked sections of `config.toml` and `redirects.conf`; commit the generated files
- `npm run check`: validate config, archive data etc
- `npm run serve`: regenerate event & theme data before handing off to Zola
- `submission_open_at`, `submissions_close_at`, `starts_at`, `ends_at`: tz-aware timestamp or `null`
- `schedule_expected_on`: just a calendar date
- `schedule_published`: self-explanatory. Change to `true` when needed
- Links are `signup` (Oengus submission link), `schedule` (Oengus), `donate` (e.g. Tiltify), `volunteer` (e.g. MS Forms; alias `contribute`). All can be set to null where needed, corresponding buttons etc will be hidden.
- `data-phase`: `upcoming`, `sub`, `sub-closed`, `schedule`, `during`, `after`. Governs display of event timeline. Landing page inlines `assets/event.js` to render current phase.

## Icons and backgrounds
- `svgs.icon` uses Bootstrap Icons SVG sprite (currently `static/icon-packs/bootstrap-icons-1.13.2.svg`)
- `get_hash(..., sha_type=256, base64=false)` used for cache busting of images
- Archive thumbnails downloaded at build time and served locally
- Current interior page artwork uses a seamless SVG tile (size done by `--wasd-key-size` in `_general.scss`). Aspect ratio 1 key wide, 4 tall

## Theme
- """Brand""" colours are in `data/theme.json`
- `npm run theme` regenerates `sass/_palette.scss` and `static/site.webmanifest`
- `brand-*` is separate from UI interactions' (`interaction-light` and `interaction-dark`) colours
- `page-dark` used for browser theme meta and manifest
- Commit the regenerated manifest, sass palette is ignored
- `npm run theme:check` validates manifest and palette
- `build.sh` runs this step for you

## Run archive
- `archive.html` - all editions and runs
- `archive-event.html` - specific edition
- `data/archive/<edition>.json` links with `content/archive/<edition>.md` via `archive_id`
- Both use `parts/archive/runs.html`
- Homepage and archive highlight use shared component with `featured=true` set
- Summary component receives k-v pairs from generated stats
