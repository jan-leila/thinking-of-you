// Draws resources/icon.png, the 25x25 launcher icon: the app's heart (same shape as src/c/toy_layout.c), black on
// transparent. usage: node tools/make-icon.js
const fs = require('fs');
const path = require('path');
const png = require('./lib/png-diff');

const SIZE = 25, R = 6, CX = 12.5, TOP = 2;
const tangent = [1.724 * R, 1.69 * R], tip = 3.5 * R;

function inside(x, y) {
  const dx = Math.abs(x - CX), dy = y - TOP;
  if (Math.hypot(dx - R, dy - R) <= R) return true;                      // a lobe
  if (dy < R || dy > tip) return false;
  // right of the middle, left of the straight side that runs from the tangent point to the tip
  const side = (tangent[0] - 0) * (dy - tip) - (tangent[1] - tip) * (dx - 0);
  return side <= 0 && (dy >= tangent[1] || dx <= R);
}

const data = new Uint8Array(SIZE * SIZE * 4);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    if (inside(x + 0.5, y + 0.5)) data[(y * SIZE + x) * 4 + 3] = 255;   // black, opaque
  }
}
fs.writeFileSync(path.join(__dirname, '..', 'resources', 'icon.png'), png.encode({ width: SIZE, height: SIZE, data }));
