import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const margin = Math.round(size * 0.18);
  const thick = Math.max(2, Math.round(size * 0.08));
  const arm = Math.round(size * 0.28);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const bracket =
        (x >= margin && x < margin + thick && y >= margin && y < margin + arm) ||
        (x >= margin && x < margin + arm && y >= margin && y < margin + thick) ||
        (x >= size - margin - thick && x < size - margin && y >= margin && y < margin + arm) ||
        (x >= size - margin - arm && x < size - margin && y >= margin && y < margin + thick) ||
        (x >= margin && x < margin + thick && y >= size - margin - arm && y < size - margin) ||
        (x >= margin && x < margin + arm && y >= size - margin - thick && y < size - margin) ||
        (x >= size - margin - thick && x < size - margin && y >= size - margin - arm && y < size - margin) ||
        (x >= size - margin - arm && x < size - margin && y >= size - margin - thick && y < size - margin);
      const index = row + 1 + x * 4;
      raw[index] = bracket ? 0xe8 : 0x24;
      raw[index + 1] = bracket ? 0xa0 : 0x22;
      raw[index + 2] = bracket ? 0x4a : 0x20;
      raw[index + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const directory = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icon");
mkdirSync(directory, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(directory, `${size}.png`), png(size));
}
