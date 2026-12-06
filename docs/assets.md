# Site assets
- `data/assets.json`: shared paths for brand icons and bg artwork
- `npm run sync` after changes
- Missing/invalid assets will be rejected by the theme generator
- Hero, event info, and interior pages share `page-tile.svg` & `footer.svg`
- Both tile & footer have a corresponding `prefers-color-scheme` style tied to the site's dark/light toggle.

## Image sources
- Use `webp` as a baseline
- See `assets/` o/w basically - anything here is not available as a route (`static/processed_images` is instead)

## Public tree

- `images/brand/`: header svg, 512x512 png for social previews & manifest, 48x48 favicon, 180x180 Apple touch icon
- `images/backgrounds/`: theme-responsive svg artwork
- `images/partners/`: svg partner logos, webp for rest
- `images/archive/<edition>/`: old logos and artwork
- `fonts/`, `icon-packs/`, `scripts/`: typefaces, Bootstrap icons and scripts

Regenerate the 512px raster from `assets/brand/icon.svg` using a vector renderer (e.g. CairoSVG to 480px width, then pad to a transparent 512px square) - keep logo centred and squared; don't dupe at multiple res