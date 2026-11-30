import { BLOCK_TYPES } from './blocks.js';
import { paintTile } from './textures.js';
import { itemType } from './items.js';
import { paintItem, ITEM_ICON_SIZE } from './itemIcons.js';

// Icons for the hotbar, inventory and crafting list.
// Items (items.js) are a flat pixel-art picture from itemIcons.js, made bigger.
// Blocks are a small 3D-looking cube, using the same pixel-art
// tiles as the world. The cube is seen from slightly above: its top face plus
// two side faces, each drawn as a slanted (skewed) copy of the 16 x 16 tile.
//
//          /\          <- top face (diamond)
//         /  \
//        |\  /|
//        | \/ |        <- left side (lighter) and right side (darker)
//         \ | /
//          \|/

const ICON_SIZE = 64;   // pixels inside the icon canvas (CSS decides how big it looks)
const HALF_WIDTH = 28;  // half the cube's width in the icon
const SLOPE = 14;       // how much the top edges tilt (half of HALF_WIDTH = classic 2:1 look)
const SIDE_HEIGHT = 30; // height of the side faces
const TOP_Y = (ICON_SIZE - (SLOPE * 2 + SIDE_HEIGHT)) / 2; // centres the cube vertically
const CENTER_X = ICON_SIZE / 2;
const OVERLAP = 0.3;    // faces overlap a hair so no background peeks through the seams

// Darkening per face, like the sun shading in the 3D world.
const LEFT_SHADE = 0.18;
const RIGHT_SHADE = 0.38;

// Each tile as a tiny 16 x 16 canvas, made once and reused.
const tileCanvases = new Map();
function getTileCanvas(name) {
  if (!tileCanvases.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    canvas.getContext('2d').putImageData(new ImageData(paintTile(name), 16, 16), 0, 0);
    tileCanvases.set(name, canvas);
  }
  return tileCanvases.get(name);
}

// Draw one tile, bent into a face shape by `transform`, then darken it.
// transform = [a, b, c, d, e, f]: where the tile's x axis, y axis and corner end up.
function drawFace(ctx, tileName, transform, darkness) {
  const unit = 1 / 16; // the transforms below are "per whole tile"; the tile is 16 px
  const [a, b, c, d, e, f] = transform;
  ctx.setTransform(a * unit, b * unit, c * unit, d * unit, e, f);
  const tile = getTileCanvas(tileName);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(tile, -OVERLAP, -OVERLAP, 16 + OVERLAP * 2, 16 + OVERLAP * 2);
  if (darkness > 0) {
    // 'source-atop' only darkens pixels that were just drawn, so see-through
    // pixels (e.g. future leaves) stay see-through.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(0, 0, 0, ${darkness})`;
    ctx.fillRect(-OVERLAP, -OVERLAP, 16 + OVERLAP * 2, 16 + OVERLAP * 2);
  }
}

// Returns a <canvas> with the icon of a block or item on it.
export function makeIcon(blockId) {
  const canvas = document.createElement('canvas');
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false; // keep the pixel art crisp

  const item = itemType(blockId);
  if (item) {
    // Draw the small picture, then copy it up to full icon size (chunky pixels).
    const small = document.createElement('canvas');
    small.width = ITEM_ICON_SIZE;
    small.height = ITEM_ICON_SIZE;
    small.getContext('2d').putImageData(new ImageData(paintItem(item.icon), ITEM_ICON_SIZE, ITEM_ICON_SIZE), 0, 0);
    ctx.drawImage(small, 0, 0, ICON_SIZE, ICON_SIZE);
    return canvas;
  }

  const textures = BLOCK_TYPES[blockId]?.textures;
  if (!textures) return canvas; // nothing to draw (e.g. air)

  // Vines and moss are flat, so their icon is flat too: the tile itself,
  // made bigger (like items). Moss is drawn as a lying-down diamond.
  if (BLOCK_TYPES[blockId].thin) {
    if (BLOCK_TYPES[blockId].attach[1] === -1) {
      drawFace(ctx, textures.top, [HALF_WIDTH, SLOPE, -HALF_WIDTH, SLOPE, CENTER_X, ICON_SIZE / 2 - SLOPE], 0);
    } else {
      ctx.drawImage(getTileCanvas(textures.side), 6, 6, ICON_SIZE - 12, ICON_SIZE - 12);
    }
    return canvas;
  }

  const w = HALF_WIDTH;
  const s = SLOPE;
  const h = SIDE_HEIGHT;

  // Left side: from the diamond's left corner down to the front corner.
  drawFace(ctx, textures.side, [w, s, 0, h, CENTER_X - w, TOP_Y + s], LEFT_SHADE);
  // Right side: from the front corner up to the diamond's right corner.
  drawFace(ctx, textures.side, [w, -s, 0, h, CENTER_X, TOP_Y + s * 2], RIGHT_SHADE);
  // Top: a diamond starting at the back corner. Drawn last so it sits on top.
  drawFace(ctx, textures.top, [w, s, -w, s, CENTER_X, TOP_Y], 0);

  return canvas;
}

// The same icon as a picture URL, for <img> tags. Made once per block or item
// and reused, so redrawing the inventory screen doesn't repaint every icon.
const iconURLs = new Map();
export function getIconURL(blockId) {
  if (!iconURLs.has(blockId)) iconURLs.set(blockId, makeIcon(blockId).toDataURL());
  return iconURLs.get(blockId);
}
