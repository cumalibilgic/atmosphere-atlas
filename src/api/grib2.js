/**
 * Minimal GRIB2 reader for the fields this app draws: one message on a regular latitude/longitude
 * grid, simple packing (5.0) or complex packing with optional spatial differencing (5.2, 5.3).
 * Those are the templates NOAA uses for GFS. Anything else throws instead of guessing.
 */
class BitReader {
  constructor(bytes, offset) {
    this.bytes = bytes;
    this.bit = offset * 8;
  }
  read(n) {
    let value = 0;
    let left = n;
    while (left > 0) {
      const used = this.bit & 7;
      const take = Math.min(8 - used, left);
      const chunk = (this.bytes[this.bit >> 3] >> (8 - used - take)) & ((1 << take) - 1);
      value = value * 2 ** take + chunk; // no bit shifts: values may need all 32 bits
      this.bit += take;
      left -= take;
    }
    return value;
  }
  align() {
    this.bit = Math.ceil(this.bit / 8) * 8;
  }
}

/** GRIB stores negative numbers as sign and magnitude, not as two's complement. */
const signed = (value, bits) => (value >= 2 ** (bits - 1) ? -(value - 2 ** (bits - 1)) : value);

function unpackSimple(bytes, offset, count, bits) {
  const out = new Float64Array(count);
  if (!bits) return out;
  const r = new BitReader(bytes, offset);
  for (let i = 0; i < count; i++) out[i] = r.read(bits);
  return out;
}

function unpackComplex(bytes, offset, count, p) {
  const r = new BitReader(bytes, offset);
  const first = [];
  let lowest = 0;
  if (p.order) {
    const bits = p.extraOctets * 8;
    for (let i = 0; i < p.order; i++) first.push(signed(r.read(bits), bits));
    lowest = signed(r.read(bits), bits);
  }
  const column = (bits) => {
    const list = Array.from({ length: p.groups }, () => r.read(bits));
    r.align();
    return list;
  };
  const refs = column(p.bits);
  const widths = column(p.widthBits).map((w) => w + p.widthRef);
  const lengths = column(p.lengthBits).map((l) => l * p.lengthStep + p.lengthRef);
  lengths[p.groups - 1] = p.lastLength;

  const out = new Float64Array(count);
  let n = 0;
  for (let g = 0; g < p.groups; g++) {
    const width = widths[g];
    // With missing value management the highest code of a group stands for "no value".
    const gap = p.missing ? 2 ** (width || p.bits) - 1 : -1;
    for (let k = 0; k < lengths[g] && n < count; k++) {
      const raw = width ? r.read(width) : 0;
      const isGap = p.missing && (width ? raw === gap : refs[g] === gap);
      out[n++] = isGap ? NaN : refs[g] + raw;
    }
  }
  if (n !== count) throw new Error('GRIB2: group lengths do not match the grid');

  if (p.order) {
    let a = 0; // previous value
    let b = 0; // the one before it
    let seen = 0;
    for (let i = 0; i < count; i++) {
      if (Number.isNaN(out[i])) continue;
      if (seen < p.order) out[i] = first[seen];
      else out[i] += lowest + (p.order === 1 ? a : 2 * a - b);
      b = a;
      a = out[i];
      seen++;
    }
  }
  return out;
}

/**
 * @param {ArrayBuffer} buffer exactly one GRIB2 message
 * @returns {{ width: number, height: number, lat0: number, lon0: number, step: number, values: Float32Array }}
 *   rows run from north to south, columns eastwards from `lon0`
 */
export function decodeGrib2(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 32 || view.getUint32(0) !== 0x47524942 || bytes[7] !== 2) throw new Error('GRIB2: not a GRIB2 message');
  let grid = null;
  let pack = null;
  let bitmap = null;
  let raw = null;

  for (let at = 16; at < bytes.length - 4; ) {
    const length = view.getUint32(at);
    const section = bytes[at + 4];
    if (length < 5) throw new Error('GRIB2: damaged section');
    const u8 = (octet) => bytes[at + octet - 1];
    const u16 = (octet) => view.getUint16(at + octet - 1);
    const u32 = (octet) => view.getUint32(at + octet - 1);

    if (section === 3) {
      if (u16(13) !== 0) throw new Error('GRIB2: unsupported grid');
      if (u8(72) !== 0) throw new Error('GRIB2: unsupported scan order');
      grid = { width: u32(31), height: u32(35), lat0: signed(u32(47), 32) / 1e6, lon0: signed(u32(51), 32) / 1e6, step: u32(64) / 1e6 };
    } else if (section === 5) {
      const template = u16(10);
      if (![0, 2, 3].includes(template)) throw new Error(`GRIB2: unsupported packing 5.${template}`);
      pack = { template, count: u32(6), reference: view.getFloat32(at + 11), binary: signed(u16(16), 16), decimal: signed(u16(18), 16), bits: u8(20) };
      if (template) {
        Object.assign(pack, { missing: u8(23), groups: u32(32), widthRef: u8(36), widthBits: u8(37), lengthRef: u32(38), lengthStep: u8(42), lastLength: u32(43), lengthBits: u8(47) });
        Object.assign(pack, template === 3 ? { order: u8(48), extraOctets: u8(49) } : { order: 0, extraOctets: 0 });
      }
    } else if (section === 6) {
      if (u8(6) === 0) bitmap = at + 6;
      else if (u8(6) !== 255) throw new Error('GRIB2: unsupported bitmap');
    } else if (section === 7) {
      const data = at + 5;
      raw = pack.template ? unpackComplex(bytes, data, pack.count, pack) : unpackSimple(bytes, data, pack.count, pack.bits);
      break;
    }
    at += length;
  }
  if (!grid || !raw) throw new Error('GRIB2: incomplete message');

  const scale = 2 ** pack.binary;
  const divide = 10 ** pack.decimal;
  const size = grid.width * grid.height;
  const values = new Float32Array(size).fill(NaN);
  let n = 0;
  for (let i = 0; i < size; i++) {
    if (bitmap !== null && !((bytes[bitmap + (i >> 3)] >> (7 - (i & 7))) & 1)) continue;
    values[i] = (pack.reference + raw[n++] * scale) / divide;
  }
  return { ...grid, values };
}
