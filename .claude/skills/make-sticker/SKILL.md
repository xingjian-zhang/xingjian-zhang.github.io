---
name: make-sticker
description: Turn a logo, photo or screenshot into a sticker for the homepage sticker corner, in the one house style (die-cut, even white border, real-world scale, transparent PNG). Use this whenever Jimmy hands over an image and says "sticker", wants to add to, redo or restyle the sticker collection, or asks for a background removed or a logo rebuilt for that corner, even if he does not name the skill.
---

# Make a sticker

Every sticker on the site should look as if it came off the same laptop lid: the art
as printed, a white paper border of even width following its outline, cut as one
piece, at a true relative size. The script does the part that must be identical each
time (border, cut line, scale, manifest). Your judgement goes into getting clean art
to feed it, and into looking at the result.

```
S=.claude/skills/make-sticker/scripts/sticker.sh
```

Needs `magick` (ImageMagick 7), `rsvg-convert` and `node`.

## The house style

- **Scale is physical.** 8 px per millimetre of real sticker, so a 60 mm sticker is
  480 px wide. Give each sticker its real width (measure it, or ask; a typical laptop
  sticker is 50–80 mm). This is what keeps a small text strip small next to a big
  mascot, and it is why the border is the same weight on all of them.
- **Border** 2.5 mm of white paper all round. Use 1.5 mm only for stickers whose short
  side is under about 15 mm, where 2.5 would swamp the art.
- **One piece.** Holes are filled with paper, inlets narrower than a border are
  closed, and the cut line is rounded by 0.5 mm.
  Separate parts must be near enough for the border to join them; the script refuses
  to write a sticker that falls apart.
- **Nothing else is baked in.** No shadow, gloss, rotation or peel: the page adds
  those in CSS so they follow the theme and the inspector's light.

The constants are at the top of the script. To change the style, change them there
and re-run `finish` for every entry in `stickers/stickers.json`.

## Where things live

- `stickers/src/` — originals (`<slug>.orig.*`, never edited), cleaned art
  (`<slug>.art.png`) and redrawn art (`<slug>.svg`). Not published.
- `stickers/stickers.json` — one entry per sticker: file, pixel size, width in mm,
  alt text, source. The record of what exists and how big each one really is; the
  corner's markup should take its sizes from here.
- `assets/images/stickers/<slug>.png` — the finished sticker. Published.

Copy what Jimmy gives you into `stickers/src/` first; pasted images sit in a
temporary folder that will not survive.

## Steps

### 1. Look at the source and choose a route

Check size, whether it has transparency, and what is around the art
(`magick identify`, and read the image). Then:

| Source | Route |
| --- | --- |
| Already on transparency, clean edges | straight to `finish` |
| One flat colour (wordmark, monogram), any background, even a mockup with its own border and shadow | `flat --pick <colour>` rebuilds the shape cleanly, then `finish` |
| Full-colour art on a plain background | `cutout`, then `finish`; add `--ink` if the art carries its own white surround |
| Shop mockup: full-colour sticker with its own white border and shadow on a pale grey backdrop | `paper` cuts along the paper's own edge (the shadow defeats `cutout`), then `finish --ink`; if the art is pale or in far-apart parts that `--ink` would lose, `finish --border-mm 0.5` instead and keep its own border |
| Photo of a real sticker, tiny, skewed, glare, or type-only | redraw as SVG, then `finish` |

Why `--ink`: a source that already has a white outline would otherwise get the house
border added on top of its own, and come out fatter than its neighbours. `--ink`
measures the border from what is printed (and any white the print encloses) and
throws the old surround away.

Why redraw: a photo keeps the lid's colour cast, the lamination glare and the blur. A
low-resolution logo rebuilt from vectors is sharper than any amount of cleaning.

**A redraw must be the real thing, not a lookalike.** Jimmy looks closely at letter
shapes and logo geometry, and a near-miss typeface or a hand-drawn version of a known
mark reads as a fake. So:

- **Marks and icons:** use the brand's own vector (its brand-resources page, or the
  SVG on Wikimedia Commons, which records its source). Never trace or draw a known
  logo by hand.
- **Type:** identify the exact typeface and weight, and set the text in that font.
  Check `fc-list` first. Many brand faces are published openly (Google Sans is on
  GitHub under the OFL). When a wordmark is custom lettering, it comes with the
  official vector rather than from a font.
- **Colours:** the brand's published values, not what the photo caught.
- **Getting the files:** downloading needs Jimmy's go-ahead. Tell him the file, the
  source and the size, and wait. Keep what you fetch in `stickers/src/vendor/` with
  a note of where it came from.
- **If the exact asset cannot be had,** stop and say so. Do not finish the sticker
  with a stand-in; offer the choice of a cleaned-up photo or waiting for the asset.

An official SVG goes straight to `finish`. Set type from the vendored font file, so
the result does not depend on what is installed:

```
magick -background none -fill '#4285f4' -font stickers/src/vendor/googlesans/GoogleSans-Bold.ttf \
  -pointsize 240 label:'#GoogleInterns' -trim +repage PNG32:stickers/src/x.art.png
```

Try the neighbouring weights against the source before settling on one. Then compare the render with the source at the same
size, overlaid or side by side, glyph by glyph: letter shapes, weight, spacing,
proportions of icon to text, stroke widths.

### 2. Clean

```
$S cutout stickers/src/x.orig.png stickers/src/x.art.png --fuzz 15
$S flat   stickers/src/x.orig.png stickers/src/x.art.png --pick '#3266cc' --fuzz 20
```

`cutout` floods in from the corners, so it stops at any closed outline. Raise
`--fuzz` (up to 60 or so) when a ring of white separates art from background and a
fringe of background colour is left on it; lower it if the flood leaks into the art.
For `paper`, `--white` is the grey level (per cent) between backdrop and paper: 97 suits a
238 backdrop, 98.6 a 248 one. `flat` cannot pick pure black (negate the source, then
`--pick '#ffffff' --color '#000000'`).
For `flat`, read the art's colour off a pixel (`magick x.png -format '%[pixel:p{x,y}]' info:`).

### 3. Finish

```
$S finish stickers/src/x.art.png --slug x --width-mm 60 --alt "Short description" \
  --source stickers/src/x.art.png [--ink] [--border-mm 1.5]
```

Two optional fields describe the sticker rather than the file, and are kept when
`finish` is re-run without them:

- `--coat gloss|matte|holo` — the laminate, which decides how light plays on it in
  the inspector. Ask if the source does not show it; most are gloss.
- `--story "..."` — one line in Jimmy's words on where and when he got it, shown on
  the sticker's back. Only he knows this: ask, and never make one up.

Slugs are lowercase-with-hyphens. Alt text says what the sticker is ("Ikon Pass
sticker"), not how it looks. With `--ink` the result comes out a little narrower than asked, since the old
surround is dropped; the manifest records the true width. The script prints the size
in pixels and millimetres and warns when the source is too small for the size asked.

### 4. Look

```
$S sheet stickers/sheet.png
```

This lays every sticker out at true relative size on the site's light and dark paper,
with the kind of shadow the page gives them. Read it, and for a new sticker also read
a 400% crop of an edge. Check:

- border the same weight as its neighbours, one piece, no pinholes;
- no fringe of the old background or old outline inside the border;
- colours as the brand has them, not as the photo caught them;
- relative size believable beside the others;
- against the original: nothing of the art lost.

Fix at the cleaning step and re-run rather than retouching the finished file. Then
show Jimmy the sheet. He picks the stickers by hand, so say plainly which ones are
rebuilt and from which assets.

## A friend's sticker

Friends send theirs through the "Add a sticker" issue form
(`.github/ISSUE_TEMPLATE/sticker.yml`), which the blank `yours` sticker in the pile
links to. The issue gives the picture, the line for the back, a name and perhaps a
link. Such a sticker differs from Jimmy's own in four ways:

- **The back is the friend's line,** not Jimmy's: use it as sent, signed with their
  name as the quotes are ("… — Pat"). Show Jimmy any edit before making it.
- **Their original stays out of the repository.** Work from a copy outside it and keep
  only the cleaned art in `stickers/src/`; give `--source` the issue's URL.
- **It is marked as theirs** as Rachel's is: `data-name` is their name, and a hidden
  `.pin-note` holds the link if they gave one.
- **Jimmy places it** and decides whether it goes up at all. Downloading the picture
  from the issue needs his go-ahead like any other file.

Commit with a `Co-authored-by` line for the friend, and answer the issue with the
link once it is live.

## Worked examples (the first five)

- `ikon-pass` — yellow art already on transparency: `finish` only, 80 mm.
- `muse` — a shop mockup with its own border and drop shadow on grey:
  `flat --pick '#3266cc'`, 55 mm. Keying the background would have kept the shadow.
- `michigan-wolverine` — art with a white outline on navy: `cutout --fuzz 60`, then
  `finish --ink`, 60 mm.
- `google-interns` — a blurry photo: reset in Google Sans Bold from the vendored font
  file, Google blue `#4285f4`, 62 mm with a 1.5 mm border.
- `meta` — same photo: Meta's official logo SVG (loop and wordmark are both outlines)
  passed straight to `finish`, 70 mm.
