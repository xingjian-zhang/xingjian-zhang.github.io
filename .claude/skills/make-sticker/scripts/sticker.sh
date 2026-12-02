#!/usr/bin/env bash
# Sticker maker for the homepage sticker corner. See ../SKILL.md for when to use which
# step. Needs ImageMagick 7 (magick), rsvg-convert (for .svg art) and node (manifest).
#
#   sticker.sh cutout <in> <out.png> [--fuzz 12]
#       Remove a plain background by flooding in from the four corners.
#   sticker.sh flat <in> <out.png> --pick '#3366cc' [--fuzz 25] [--color '#...']
#       Rebuild one-colour art as a clean, enlarged shape in that colour.
#   sticker.sh paper <in> <out.png> [--white 97]
#       Cut a shop mockup along its own white paper edge, dropping backdrop and shadow.
#   sticker.sh finish <art.png|art.svg> --slug <name> --width-mm <n> --alt <text>
#                     [--border-mm 2.5] [--ink] [--source <path>] [--out-dir <dir>]
#                     [--coat gloss|matte|holo] [--story <text>]
#       Art on transparency in, finished die-cut sticker out, manifest updated.
#   sticker.sh sheet <out.png> [dir]
#       Contact sheet of every finished sticker on the light and dark page colours.
#
# The house style lives in the constants below; change it here and re-run `finish`
# for every sticker rather than touching single files.

set -euo pipefail

PPM=8              # Pixels per millimetre of real sticker in the finished file.
SS=2               # Work at this multiple and scale down at the end, for clean edges.
PAPER='#ffffff'    # The sticker's own paper, which shows as its border.
ROUND_MM=0.5       # How far the cut line is rounded off.
LIGHT='#fcfbf8'    # --paper of the site, light and dark, for the contact sheet.
DARK='#1e1c19'

ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
OUT_DIR="$ROOT/assets/images/stickers"
MANIFEST="$ROOT/stickers/stickers.json"

die() { echo "sticker: $*" >&2; exit 1; }
px() { awk -v a="$1" -v b="$2" 'BEGIN { printf "%d", a * b + .5 }'; }

# White where the picture is, black outside it, with every enclosed hole filled in.
fill_holes() {
  magick "$1" -bordercolor black -border 1 -fill red -draw 'color 0,0 floodfill' \
    -fill white +opaque red -fill black -opaque red -shave 1x1 "$2"
}

cmd="${1:-}"; shift || true

case "$cmd" in
cutout)
  in="$1"; out="$2"; shift 2; fuzz=12
  while [ $# -gt 0 ]; do case "$1" in --fuzz) fuzz="$2"; shift 2;; *) die "unknown option $1";; esac; done
  read -r w h < <(magick "$in" -format '%w %h\n' info:)
  magick "$in" -alpha set -fuzz "$fuzz%" -fill none \
    -draw "alpha 0,0 floodfill" -draw "alpha $((w - 1)),0 floodfill" \
    -draw "alpha 0,$((h - 1)) floodfill" -draw "alpha $((w - 1)),$((h - 1)) floodfill" \
    -trim +repage "$out"
  ;;

flat)
  in="$1"; out="$2"; shift 2; fuzz=25; pick=''; color=''
  while [ $# -gt 0 ]; do case "$1" in
    --pick) pick="$2"; shift 2;; --fuzz) fuzz="$2"; shift 2;; --color) color="$2"; shift 2;;
    *) die "unknown option $1";; esac; done
  [ -n "$pick" ] || die "flat needs --pick <colour of the art>"
  # Enlarged first, so that the hard threshold lands on a smooth outline.
  magick "$in" -background white -alpha remove -filter Lanczos -resize 400% \
    -fuzz "$fuzz%" -fill black +opaque "$pick" -fill white -opaque "$pick" \
    -colorspace gray -blur 0x2 -threshold 50% -blur 0x.7 "$out.mask.png"
  magick "$out.mask.png" -background "${color:-$pick}" -alpha shape -trim +repage "PNG32:$out"
  rm -f "$out.mask.png"
  ;;

paper)
  # A shop mockup: a white-bordered sticker on a slightly darker backdrop, with a
  # shadow. Cut along the paper's own edge, which is the only thing whiter than the
  # backdrop, and keep everything it encloses. The shadow is left behind.
  in="$1"; out="$2"; shift 2; white=97
  while [ $# -gt 0 ]; do case "$1" in --white) white="$2"; shift 2;; *) die "unknown option $1";; esac; done
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  magick "$in" -colorspace gray -threshold "$white%" -morphology Open Disk:1.5 \
    -define connected-components:keep-top=2 -define connected-components:mean-color=true \
    -connected-components 8 -threshold 50% "$tmp/white.png"
  fill_holes "$tmp/white.png" "$tmp/whole.png"
  magick "$in" \( "$tmp/whole.png" -morphology Erode Disk:1.5 -blur 0x.7 \) -alpha off \
    -compose CopyOpacity -composite -trim +repage "PNG32:$out"
  ;;

finish)
  art="$1"; shift; slug=''; width=''; alt=''; border=2.5; ink=0; source=''; story=''; coat=''
  while [ $# -gt 0 ]; do case "$1" in
    --slug) slug="$2"; shift 2;; --width-mm) width="$2"; shift 2;; --alt) alt="$2"; shift 2;;
    --border-mm) border="$2"; shift 2;; --ink) ink=1; shift;; --source) source="$2"; shift 2;;
    --story) story="$2"; shift 2;; --coat) coat="$2"; shift 2;;
    --out-dir) OUT_DIR="$2"; shift 2;; *) die "unknown option $1";; esac; done
  [ -n "$slug" ] && [ -n "$width" ] && [ -n "$alt" ] || die "finish needs --slug, --width-mm and --alt"

  q=$((PPM * SS))
  art_w=$(px "$(awk -v w="$width" -v b="$border" 'BEGIN { print w - 2 * b }')" "$q")
  r=$(px "$border" "$q")
  pad=$((r * 2 + 8))
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

  # 1. The art, trimmed, at working size.
  if [[ "$art" == *.svg ]]; then
    rsvg-convert -w $((art_w * 2)) "$art" -o "$tmp/raw.png"
  else
    cp "$art" "$tmp/raw.png"
  fi
  # Cropped to what is not transparent. Not -trim, which goes by the corner's colour
  # and would eat into art that reaches its own edge in one flat colour.
  box="$(magick "$tmp/raw.png" -alpha set -alpha extract -threshold 5% -format '%@' info: 2>/dev/null)"
  have="${box%%x*}"
  # Nothing transparent at all: the whole picture is the art.
  if [ "${have:-0}" -le 0 ]; then box="$(magick "$tmp/raw.png" -format '%wx%h+0+0' info:)"; have="${box%%x*}"; fi
  [ "$have" -ge $((art_w / SS)) ] || echo "sticker: warning: source is ${have}px wide and the sticker wants $((art_w / SS))px; it will look soft" >&2
  magick "$tmp/raw.png" -crop "$box" +repage -filter Lanczos -resize "${art_w}x" \
    -background none -gravity center -extent "%[fx:w+2*$pad]x%[fx:h+2*$pad]" "$tmp/art.png"

  # 2. Its silhouette. With --ink the source's own white surround is not part of it:
  #    only what is printed, and whatever white the print encloses.
  magick "$tmp/art.png" -alpha extract -threshold 50% "$tmp/sil.png"
  if [ "$ink" = 1 ]; then
    magick "$tmp/art.png" -background white -alpha remove -fuzz 14% -fill white -opaque white \
      -fill black +opaque white -negate "$tmp/sil.png" -compose multiply -composite "$tmp/sil.png"
    # Specks left over from the old surround's edge are not print.
    magick "$tmp/sil.png" -define connected-components:mean-color=true \
      -define connected-components:area-threshold="$(px "$(px 1.5 "$q")" "$(px 1.5 "$q")")" \
      -connected-components 8 -threshold 50% "$tmp/sil.png"
    fill_holes "$tmp/sil.png" "$tmp/inked.png"
    magick "$tmp/art.png" \( "$tmp/inked.png" -morphology Dilate Disk:1.5 -blur 0x.8 \) \
      -alpha off -compose CopyOpacity -composite "$tmp/art.png"
  fi

  # 3. The cut line: the silhouette grown by the border all round, holes filled and
  #    corners rounded. It is grown half a border too far and taken back again, which
  #    closes inlets narrower than a border: a real die would not cut them, and they
  #    would tear. Grown at a quarter size, which is quick and loses nothing
  #    that the rounding would keep.
  magick "$tmp/sil.png" -resize 25% -threshold 30% -morphology Dilate "Disk:$(awk -v r="$r" 'BEGIN { print r * 1.5 / 4 }')" \
    -morphology Erode "Disk:$(awk -v r="$r" 'BEGIN { print r * .5 / 4 }')" \
    -filter Triangle -resize "$(magick "$tmp/sil.png" -format '%wx%h!' info:)" \
    -blur "0x$(awk -v m="$ROUND_MM" -v q="$q" 'BEGIN { print m * q }')" -threshold 50% "$tmp/grown.png"
  fill_holes "$tmp/grown.png" "$tmp/cut.png"
  pieces=$(($(magick "$tmp/cut.png" -connected-components 8 -format '%k' info:) - 1))
  [ "$pieces" = 1 ] || die "the border leaves $pieces separate pieces; move the parts closer in the art or raise --border-mm"

  # 4. Paper under the art, cut along the line, scaled down.
  mkdir -p "$OUT_DIR"
  out="$OUT_DIR/$slug.png"
  magick "$tmp/art.png" \( +clone -alpha off -fill "$PAPER" -colorize 100 \) +swap -compose over -composite \
    \( "$tmp/cut.png" -blur 0x.6 \) -alpha off -compose CopyOpacity -composite \
    -trim +repage -filter Lanczos -resize "$((100 / SS))%" -strip \
    -define png:compression-level=9 "PNG32:$out"

  read -r w h < <(magick "$out" -format '%w %h\n' info:)
  mkdir -p "$(dirname "$MANIFEST")"
  SLUG="$slug" W="$w" H="$h" ALT="$alt" MM="$(awk -v w="$w" -v p="$PPM" 'BEGIN { printf "%.1f", w / p }')" BORDER="$border" SRC="${source:-${art#"$ROOT"/}}" INK="$ink" STORY="$story" COAT="$coat" \
  node -e '
    const fs = require("fs"), file = process.argv[1], e = process.env;
    const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
    const entry = { slug: e.SLUG, file: `assets/images/stickers/${e.SLUG}.png`, width: +e.W, height: +e.H,
      widthMm: +e.MM, borderMm: +e.BORDER, alt: e.ALT, source: e.SRC, ...(e.INK === "1" ? { ink: true } : {}),
      ...(e.COAT ? { coat: e.COAT } : {}), ...(e.STORY ? { story: e.STORY } : {}) };
    const at = list.findIndex((s) => s.slug === e.SLUG);
    if (at < 0) list.push(entry); else list[at] = { ...list[at], ...entry };
    fs.writeFileSync(file, JSON.stringify(list, null, 2) + "\n");
  ' "$MANIFEST"
  echo "$out  ${w}x${h}px  $(awk -v w="$w" -v h="$h" -v p="$PPM" 'BEGIN { printf "%.0fx%.0fmm", w / p, h / p }')"
  ;;

sheet)
  out="$1"; dir="${2:-$OUT_DIR}"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  n=0
  for f in "$dir"/*.png; do
    n=$((n + 1))
    # The shadow the page would give it, so the white border can be judged on white.
    magick "$f" \( +clone -background black -shadow 30x3+0+3 \) +swap -background none -layers merge +repage \
      "$tmp/$(printf '%03d' "$n").png"
  done
  [ "$n" -gt 0 ] || die "no stickers in $dir"
  for bg in "$LIGHT" "$DARK"; do
    magick montage "$tmp"/0*.png -background "$bg" -geometry +28+28 -tile 3x "$tmp/sheet-${bg#\#}.png"
  done
  magick "$tmp/sheet-${LIGHT#\#}.png" "$tmp/sheet-${DARK#\#}.png" -append "$out"
  echo "$out"
  ;;

*) sed -n '2,17p' "$0"; exit 1;;
esac
