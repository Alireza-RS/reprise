// Paints how sure the network is of each key at each moment, as a glow in the
// colour that the look gives to the canvas.

import { KEYS, LOWEST_KEY, type Activity } from '../../engine/transcribe/net';

/** What to paint: some columns of the picture, and the keys from the lowest to the highest one shown. */
export interface Part {
  from: number;
  to: number;
  low: number;
  high: number;
}

/** So many columns are looked at for each point of a canvas, at the most. */
const LOOKS = 12;

/** The colour of an element, whatever way the stylesheet has of saying it. */
function colourOf(pen: CanvasRenderingContext2D): readonly [number, number, number] {
  pen.fillStyle = getComputedStyle(pen.canvas).color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!];
}

/** Paints it as wide as the canvas is to be, in points, and one point high for each key. */
export function paintGlow(
  canvas: HTMLCanvasElement,
  activity: Activity | null,
  { from, to, low, high }: Part,
  wide: number,
): void {
  canvas.width = Math.max(1, Math.min(wide, to - from));
  canvas.height = high - low + 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) return;
  const [r, g, b] = colourOf(pen);
  const image = pen.createImageData(canvas.width, canvas.height);
  const { data, width, height } = image;
  const each = (to - from) / width;
  const step = Math.max(1, Math.floor(each / LOOKS));
  if (activity) {
    for (let x = 0; x < width; x += 1) {
      const first = Math.max(0, Math.floor(from + x * each));
      const last = Math.min(
        activity.columns,
        Math.max(first + 1, Math.floor(from + (x + 1) * each)),
      );
      for (let y = 0; y < height; y += 1) {
        const key = high - y - LOWEST_KEY;
        if (key < 0 || key >= KEYS) continue;
        let most = 0;
        for (let column = first; column < last; column += step)
          most = Math.max(most, activity.sounds[column * KEYS + key]!);
        // (Faint traces stay fainter than they are: what counts should stand out.)
        data[(y * width + x) * 4 + 3] = 255 * Math.min(1, most * most * 1.3);
      }
    }
    for (let i = 0; i < data.length; i += 4) [data[i], data[i + 1], data[i + 2]] = [r, g, b];
  }
  pen.putImageData(image, 0, 0);
}
