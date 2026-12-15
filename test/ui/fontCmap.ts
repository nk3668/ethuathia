/**
 * Reads which code points a bundled `.woff2` font covers (its `cmap` table), so a test can prove
 * every reserved map glyph is really in the font and not a system-font fallback. Only the parts
 * needed: the WOFF2 table directory, the Brotli stream, and cmap formats 4 and 12.
 */
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

/** WOFF2 known-tag indexes we need (spec table). */
const TAG_CMAP = 0;
const TAG_GLYF = 10;
const TAG_LOCA = 11;

function base128(buf: Buffer, at: number): { value: number; next: number } {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[at + i] as number;
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, next: at + i + 1 };
  }
  throw new Error('bad UIntBase128');
}

/** The cmap table bytes of a WOFF2 file. */
function cmapTable(file: Buffer): Buffer {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const numTables = file.readUInt16BE(12);
  const compressedSize = file.readUInt32BE(20);
  let at = 48;
  let offset = 0;
  let found: { offset: number; length: number } | null = null;
  for (let i = 0; i < numTables; i++) {
    const flags = file[at++] as number;
    const tag = flags & 0x3f;
    if (tag === 0x3f) at += 4;
    const version = flags >> 6;
    const orig = base128(file, at);
    at = orig.next;
    let length = orig.value;
    // glyf and loca are stored transformed when their version is 0; every other table, when it is not 0.
    const transformed = tag === TAG_GLYF || tag === TAG_LOCA ? version === 0 : version !== 0;
    if (transformed) {
      const t = base128(file, at);
      at = t.next;
      length = t.value;
    }
    if (tag === TAG_CMAP) found = { offset, length };
    offset += length;
  }
  if (found === null) throw new Error('no cmap table');
  const data = brotliDecompressSync(file.subarray(at, at + compressedSize));
  return data.subarray(found.offset, found.offset + found.length);
}

/** The set of code points a cmap covers (formats 4 and 12). */
export function coveredCodePoints(path: string): Set<number> {
  const cmap = cmapTable(readFileSync(path));
  const covered = new Set<number>();
  const records = cmap.readUInt16BE(2);
  for (let r = 0; r < records; r++) {
    const sub = cmap.readUInt32BE(4 + r * 8 + 4);
    const format = cmap.readUInt16BE(sub);
    if (format === 4) {
      const segs = cmap.readUInt16BE(sub + 6) / 2;
      const ends = sub + 14;
      const starts = ends + segs * 2 + 2;
      const deltas = starts + segs * 2;
      const rangeOffsets = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = cmap.readUInt16BE(ends + s * 2);
        const start = cmap.readUInt16BE(starts + s * 2);
        const delta = cmap.readUInt16BE(deltas + s * 2);
        const rangeOffset = cmap.readUInt16BE(rangeOffsets + s * 2);
        for (let c = start; c <= end && c < 0xffff; c++) {
          // With a range offset the glyph id is read from the array it points into; 0 means missing.
          const indexed = rangeOffset === 0 ? 1 : cmap.readUInt16BE(rangeOffsets + s * 2 + rangeOffset + (c - start) * 2);
          const glyph = indexed === 0 ? 0 : (rangeOffset === 0 ? c + delta : indexed + delta) & 0xffff;
          if (glyph !== 0) covered.add(c);
        }
      }
    } else if (format === 12) {
      const groups = cmap.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const at = sub + 16 + g * 12;
        const start = cmap.readUInt32BE(at);
        const end = cmap.readUInt32BE(at + 4);
        for (let c = start; c <= end; c++) covered.add(c);
      }
    }
  }
  return covered;
}
