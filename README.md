# warwickspeedrun

This repository is for the website of Warwick's Awesome Speedruns and Demos (WASD).

## Installation

1. Install [Zola](https://www.getzola.org/documentation/getting-started/installation/), currently 0.23.6
2. Clone this repo (with submodules) `git clone --recurse-submodules`
3. Install dependencies with `npm ci`, then run `npm run serve` (requires Node.js and Zola 0.23.6 at `./bin/zola`) in the project root
    - This rebuilds the website on changes, and serves it at http://127.0.0.1:1111
4. HTML Templates are in `/templates`, and content is mostly in `/content`, with homepage content in `content/front/` and the runners guide in `content/guides/runner/`.

- The site auto-redeploys on push, after the GitHub Actions workflow has completed. It is currently hosted on UWCS' Beryllium, and managed by Portainer GitOps. Stbale shortcut links can be tweaked in the non-generated part of `redirects.conf`
- If something breaks in prod but not locally, it could be `purgecss`, which is run automatically to reduce bloat from Bootstrap. Test it locally and add exceptions to `safelist` in `purgecss.config.js`
- Annual event details and changing redirect destinations reside in `data/event.json`
    - Run `npm run event` after edits and commit the updated `config.toml` and `redirects.conf`. See [event workflow](templates/README.md#event-generation).
- Theme colours live in `data/theme.json`; run `npm run theme` after editing them. See `templates/README.md` for the layout and theme workflow.
- Asset paths are defined in `data/assets.json`; see `docs/assets.md` for logo and background maintenance.

Run `npm run check` to validate configuration and archive data and check the event lifecycle and archive importer. `npm run sync` regenerates the theme, event configuration and archive statistics.

## Run archive

Old editions of WASD are catalogued in JSON under `data/archive` and each have pages under `content/archive`:
-  See [archive maintenance](docs/archive.md) for importing Oengus schedules, matching recordings, catalogue validation and more
-  Builds populate missing YouTube thumbnails into `assets/thumbnails` - intended as a cache, not to be committed. Page load times were significantly quicker during testing without the third-party dependence
-  Zola additionally generates responsive `webp` variants under `static/processed_images` - also not to be committed. Intended to avoid having to store multiple variants of the same image

## Running locally as a container
- `build.sh` generates `prod/public` and `draft/public` respectively
- Override the default URLs of `https://warwickspeed.run` and `https://draft.warwickspeed.run` by setting `PROD_BASE_URL` and `DRAFT_BASE_URL` respectively, e.g. `PROD_BASE_URL=http://127.0.0.1:1111 DRAFT_BASE_URL=http://127.0.0.1:1112 ./build.sh`
- `docker build -t warwickspeedrun .`
- `docker compose -f docker-compose.local.yml up` - the standard `docker-compose.yml` pulls the published GCHR image

This is useful for testing `nginx` shenanigans properly, and makes things easier if e.g. you're pointing a Cloudflare tunnel at the website to host via a real domain.
