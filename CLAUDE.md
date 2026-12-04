# Personal website maintenance

This is Xingjian (Jimmy) Zhang's static academic website at xingjianz.com.
Preserve existing content, routes, links, visual rendering and interaction timing.
Use HTML, CSS and vanilla JavaScript; do not introduce a frontend framework.

## Build and preview

Use the pinned Node/Ruby versions and lockfiles. Run `npm ci`, `bundle install`,
then `npm run build`. The Node prebuild inserts shared components and publication
HTML before locked Jekyll renders `_site`. `npm run dev` rebuilds and serves on
port 4000; `npm run preview` serves the last build. Do not use `file://` previews
or plain `jekyll serve`, which bypass the prebuild.

## Ownership

- Page content: `index.html`, `pages/*.html`, `ai-coding-setup.md`.
- Shared markup: `components/`; document wrapper: `_layouts/default.html`.
- Paper content: `assets/data/publications.bib` only. Build metadata (venue/kind/
  tags) lives in `scripts/lib/publication-meta.json`; renderer/parser in
  `scripts/lib/publications.mjs`. Never restore a hand-maintained paper duplicate.
- CSS: `assets/css/styles.css` followed by homepage `home-motion.css`, then
  `home-pixel.css` (pixel card and portrait frame, scoped under the
  `.pixel` class on the homepage `<html>`). Keep declaration values, cascade
  order and specificity unchanged during cleanup.
- Homepage foot: `home-records.css`/`homeRecords.js` (record crate and the shared
  `.inspect` look), then `home-stickers.css`/`homeStickers.js` (sticker corner, its
  own `.inspect-stickers` dialog, and `.stickers-loose`, the page-wide layer a sticker
  joins when dragged off the pile; nothing is kept across loads). The `data-spot`
  stickers start on that layer just after the name of the matching
  `data-sticker-spot` Research Experience entry, where it fits (`portrait`: on the
  portrait frame's bottom right corner, when it is at least twice the sticker's width). Sticker images come from the `make-sticker` skill;
  sizes in `index.html` follow `stickers/stickers.json` (unpublished, with sources).
- Fonts: exact local Source Sans 3 and Bootstrap Icons files; preserve metrics.
  The sticker backs are written in Nothing You Could Do (`home-stickers.css`); each
  line is the button's `data-note` in `index.html`, mirrored as `story` in the manifest.
  Friends send stickers through the issue form `.github/ISSUE_TEMPLATE/sticker.yml`,
  which the blank `yours` sticker links to; the skill says how theirs differ.
  A sticker held up puts `#sticker-<file name>` in the address, and a page opened
  there holds it up (`homeStickers.js`), so `/#sticker-yours` is the link to share.
- Runtime JS: `theme.js`, `homeInteractions.js`, homepage `homeCats.js` (kittens)
  and `homePixel.js` (kittens' scroll glance), and legacy-page
  `publications.js`. Homepage profile icons are Bootstrap Icons font glyphs.
- Absolute component/asset URLs work at every page depth.

## Verification and publishing

Follow README.md and tests/README.md. Build the immutable Git reference before
A/A and candidate tests. Require exactly zero decoded RGBA differences: no masks,
perceptual tolerance or antialiasing exclusions. Compare each browser with its own
reference in the same environment. Keep performance tests separate from visuals.

`npm test`, `npm run check`, `npm run test:aa`, `npm run test:visual` and
`npm run test:performance` are the maintenance commands. Keep generated output,
reports and Node dependencies out of the published artifact. Preserve analytics.

Local commits, pushes and successful live deployments are separate states.
Do not push or change Pages settings unless the user requests publication.
