// Draws the cloud sticker's art: a cloud built from a few soft blobs, sampled onto a
// coarse grid so it reads as pixels (one cell is one millimetre of sticker), shaded
// from white down to sky blue with an ordered dither. Run from the repository root:
//   node stickers/src/cloud.mjs | magick -size 46x28 -depth 8 rgba:- -filter point -resize 800% PNG32:stickers/src/cloud.art.png
const W = 46, H = 28;
// The blobs: centre x, centre y, radius, in cells.
const BLOBS = [[11, 18, 7.5], [19, 12.5, 9], [29, 10.5, 9.5], [36, 17, 7.5], [23, 19, 7.5], [30, 20, 6.5]];
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const WHITE = [255, 255, 255], PALE = [214, 232, 252], SKY = [164, 201, 245], EDGE = [92, 146, 224];
// How far inside the cloud a cell is: the largest margin to any blob's rim, and never below the flat base.
const depth = (x, y) => (y > 23.5 ? -1 : Math.max(...BLOBS.map(([cx, cy, r]) => r - Math.hypot(x + .5 - cx, y + .5 - cy))));
const out = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = depth(x, y);
  if (d < 0) continue;
  const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => depth(x + dx, y + dy) < 0);
  // Shade grows toward the bottom and the right, away from the light.
  const shade = (y - 9) / 14 + (x - 23) / 90 + (BAYER[y % 4][x % 4] / 16 - .5) * .45;
  const colour = rim ? EDGE : shade > .78 ? SKY : shade > .42 ? PALE : WHITE;
  out.set([...colour, 255], (y * W + x) * 4);
}
process.stdout.write(out);
