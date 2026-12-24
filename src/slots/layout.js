// Where things are in the slot machine picture.
// The source scene is cropped to a square and scaled down to SCENE.out pixels.
export const SCENE = { cropX: 40, cropY: 60, crop: 1174, out: 576 };
const s = SCENE.out / SCENE.crop;

/** Converts source picture coordinates to output pixels. */
export const px = (x) => Math.round((x - SCENE.cropX) * s);
export const py = (y) => Math.round((y - SCENE.cropY) * s);

export const CELL = 79; // height of one reel cell
export const ROWS = 3;
export const REEL_W = 106;
export const SYMBOL_SIZE = 70; // longest side of a symbol
// top-left corners of the three windows (1 px of overlap hides the old window edge)
export const REEL_X = [259, 522, 785].map((x) => px(x) - 1);
export const WIN_Y = py(357) - 2;
// glowing berries on the vines
export const BERRIES = [[151, 115], [102, 197], [73, 355], [1063, 107], [1161, 126], [1121, 195], [1185, 315]]
  .map(([x, y]) => ({ x: px(x), y: py(y) }));
