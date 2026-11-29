/**
 * Getting a phone photo of a nutrition label into a state Tesseract can read.
 *
 * All of this runs in the browser on a canvas — the picture never leaves the
 * device. Nothing here calls out to a service, and there is no per-image cost.
 *
 * The steps that matter, in order: respect the camera's orientation, scale to
 * a size the OCR engine likes, crop to the panel, flatten to grey, stretch the
 * contrast, and optionally threshold hard for a difficult photo.
 */

export type Crop = {
  /** All four are fractions of the source, 0–1. */
  x: number;
  y: number;
  width: number;
  height: number;
};

export const FULL_CROP: Crop = { x: 0, y: 0, width: 1, height: 1 };

export type PreprocessOptions = {
  /** Quarter turns clockwise. */
  rotation?: 0 | 90 | 180 | 270;
  crop?: Crop;
  /** Grey plus a contrast stretch. On by default; it is almost always right. */
  enhance?: boolean;
  /** Hard black-and-white for a shadowed or glossy photo. */
  threshold?: boolean;
  /** Longest edge after scaling. Tesseract gains nothing above this. */
  maxEdge?: number;
};

/**
 * Reads a file into a canvas, honouring the orientation the camera recorded.
 *
 * `createImageBitmap` with `imageOrientation` is the reliable path where it
 * exists; the `<img>` fallback covers older Safari, which applies EXIF
 * orientation itself when drawing.
 */
export async function fileToCanvas(file: Blob, maxEdge = 1800): Promise<HTMLCanvasElement> {
  let width: number;
  let height: number;
  let source: CanvasImageSource;

  const bitmap = await decodeBitmap(file);
  if (bitmap) {
    width = bitmap.width;
    height = bitmap.height;
    source = bitmap;
  } else {
    // Safari before 16.4, and anything that refuses the blob. Browsers apply
    // EXIF orientation themselves when drawing an <img>, so this path is
    // correct too — only slower.
    const image = await loadViaElement(file);
    width = image.naturalWidth;
    height = image.naturalHeight;
    source = image;
  }

  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not open the image.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ('close' in source && typeof source.close === 'function') source.close();
  return canvas;
}

/** Returns null rather than throwing, so the caller can fall back cleanly. */
async function decodeBitmap(file: Blob): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Older Safari rejects the option rather than ignoring it.
  }
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

function loadViaElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be opened as an image.'));
    };
    image.src = url;
  });
}

/** Applies rotation and crop, returning a new canvas. */
function rotateAndCrop(source: HTMLCanvasElement, rotation: number, crop: Crop): HTMLCanvasElement {
  const sx = Math.round(crop.x * source.width);
  const sy = Math.round(crop.y * source.height);
  const sw = Math.max(1, Math.round(crop.width * source.width));
  const sh = Math.max(1, Math.round(crop.height * source.height));

  const turned = rotation === 90 || rotation === 270;
  const canvas = document.createElement('canvas');
  canvas.width = turned ? sh : sw;
  canvas.height = turned ? sw : sh;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not process the image.');
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(source, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  context.restore();
  return canvas;
}

/**
 * Grey, then a contrast stretch between the 2nd and 98th percentile of
 * brightness. Clipping at percentiles rather than the absolute darkest and
 * lightest pixels stops one glare spot from flattening the whole image.
 */
function enhanceContrast(context: CanvasRenderingContext2D, width: number, height: number): void {
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  const histogram = new Uint32Array(256);

  for (let i = 0; i < data.length; i += 4) {
    // Rec. 601 luma: closer to perceived brightness than a flat average.
    const grey = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
    const value = grey < 0 ? 0 : grey > 255 ? 255 : Math.round(grey);
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    histogram[value] += 1;
  }

  const pixels = width * height;
  const lowTarget = pixels * 0.02;
  const highTarget = pixels * 0.98;
  let seen = 0;
  let low = 0;
  let high = 255;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value];
    if (seen >= lowTarget) {
      low = value;
      break;
    }
  }
  seen = 0;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value];
    if (seen >= highTarget) {
      high = value;
      break;
    }
  }

  const span = high - low;
  // A flat image has nothing to stretch; leaving it grey beats amplifying noise.
  if (span < 16) {
    context.putImageData(image, 0, 0);
    return;
  }

  const lookup = new Uint8ClampedArray(256);
  for (let value = 0; value < 256; value += 1) {
    lookup[value] = ((value - low) / span) * 255;
  }
  for (let i = 0; i < data.length; i += 4) {
    const value = lookup[data[i]];
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }
  context.putImageData(image, 0, 0);
}

/**
 * Local adaptive threshold for photos the contrast stretch cannot save —
 * a shadow across half the panel, or a glossy wrapper. Each pixel is compared
 * to the mean of its neighbourhood rather than to a single global cutoff.
 */
function adaptiveThreshold(
  context: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;

  // Summed-area table over the grey channel, so each window mean is O(1).
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += data[(y * width + x) * 4];
      integral[(y + 1) * (width + 1) + (x + 1)] = integral[y * (width + 1) + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(8, Math.round(Math.min(width, height) / 40));
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (width + 1) + (x1 + 1)] -
        integral[y0 * (width + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (width + 1) + x0] +
        integral[y0 * (width + 1) + x0];
      const mean = sum / count;
      const index = (y * width + x) * 4;
      // The 8% margin keeps paper white instead of speckling it.
      const value = data[index] < mean * 0.92 ? 0 : 255;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
    }
  }
  context.putImageData(image, 0, 0);
}

/** The whole pipeline, returning a canvas ready to hand to the OCR worker. */
export function preprocess(
  source: HTMLCanvasElement,
  options: PreprocessOptions = {}
): HTMLCanvasElement {
  const { rotation = 0, crop = FULL_CROP, enhance = true, threshold = false } = options;
  const canvas = rotateAndCrop(source, rotation, crop);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not process the image.');

  if (enhance || threshold) enhanceContrast(context, canvas.width, canvas.height);
  if (threshold) adaptiveThreshold(context, canvas.width, canvas.height);
  return canvas;
}

/**
 * Nutrition panels are mostly small text. Below about 1000px on the long edge
 * Tesseract starts dropping the sub-lines, so a small crop is scaled back up.
 */
export function ensureReadableSize(canvas: HTMLCanvasElement, minEdge = 1000): HTMLCanvasElement {
  const longest = Math.max(canvas.width, canvas.height);
  if (longest >= minEdge) return canvas;
  // iOS caps how large a canvas may be — roughly 16.7 million pixels on a
  // recent iPhone, less on an old one. Going over does not throw; it silently
  // returns a blank canvas, which would look like OCR failing for no reason.
  const AREA_CAP = 10_000_000;
  const byEdge = Math.min(3, minEdge / longest);
  const byArea = Math.sqrt(AREA_CAP / (canvas.width * canvas.height));
  const scale = Math.max(1, Math.min(byEdge, byArea));
  if (scale <= 1.001) return canvas;
  const scaled = document.createElement('canvas');
  scaled.width = Math.round(canvas.width * scale);
  scaled.height = Math.round(canvas.height * scale);
  const context = scaled.getContext('2d');
  if (!context) return canvas;
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, scaled.width, scaled.height);
  return scaled;
}
