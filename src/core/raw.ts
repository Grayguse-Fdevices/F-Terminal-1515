/**
 * RAW photo support (beta): extracts the largest complete JPEG embedded in a camera RAW file.
 * Most cameras (CR2/CR3/NEF/ARW/DNG/ORF/RAF/PEF…) embed a full-size or large preview JPEG.
 * This is NOT a demosaic of the sensor data – see docs/LIMITATIONS.md.
 */
export interface EmbeddedJpeg { start: number; end: number; width: number; height: number }

function parseJpegAt(b: Uint8Array, start: number): EmbeddedJpeg | null {
  let i = start + 2;
  let width = 0, height = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return null;
    if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
      height = (b[i + 5] << 8) | b[i + 6];
      width = (b[i + 7] << 8) | b[i + 8];
    }
    if (m === 0xda) {
      // Entropy-coded data: the first FF D9 (not FF 00 stuffing / RSTn) is the end of image.
      let j = i + 2 + len;
      while (j + 1 < b.length) {
        if (b[j] === 0xff) {
          const n = b[j + 1];
          if (n === 0xd9) return width && height ? { start, end: j + 2, width, height } : null;
          if (n !== 0x00 && !(n >= 0xd0 && n <= 0xd7) && n !== 0xff) {
            // another marker (progressive scans): continue parsing markers from here
            i = j;
            break;
          }
        }
        j++;
      }
      if (j + 1 >= b.length) return null;
      continue;
    }
    i += 2 + len;
  }
  return null;
}

export function findEmbeddedJpeg(b: Uint8Array): EmbeddedJpeg | null {
  let best: EmbeddedJpeg | null = null;
  for (let i = 0; i + 3 < b.length; i++) {
    if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) {
      const j = parseJpegAt(b, i);
      if (j && (!best || j.width * j.height > best.width * best.height)) best = j;
      if (j) i = j.end - 1;
    }
  }
  return best;
}
