/**
 * Pure TypeScript ISO/IEC 18004 QR Code Generator (Byte mode, ECC Level M, Versions 1-12).
 * Zero external dependencies; generates SVG and UTF-8 terminal QR codes for TOTP enrollment.
 */

interface VersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecCodewordsPerBlock: number;
  group1Blocks: number;
  group1DataCodewords: number;
  group2Blocks: number;
  group2DataCodewords: number;
  alignmentCoords: number[];
}

const VERSION_SPECS_M: VersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 16, ecCodewordsPerBlock: 10, group1Blocks: 1, group1DataCodewords: 16, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [] },
  { version: 2, size: 25, totalDataCodewords: 28, ecCodewordsPerBlock: 16, group1Blocks: 1, group1DataCodewords: 28, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 44, ecCodewordsPerBlock: 26, group1Blocks: 1, group1DataCodewords: 44, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 64, ecCodewordsPerBlock: 18, group1Blocks: 2, group1DataCodewords: 32, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 86, ecCodewordsPerBlock: 24, group1Blocks: 2, group1DataCodewords: 43, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 108, ecCodewordsPerBlock: 16, group1Blocks: 4, group1DataCodewords: 27, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 34] },
  { version: 7, size: 45, totalDataCodewords: 124, ecCodewordsPerBlock: 18, group1Blocks: 4, group1DataCodewords: 31, group2Blocks: 0, group2DataCodewords: 0, alignmentCoords: [6, 22, 38] },
  { version: 8, size: 49, totalDataCodewords: 154, ecCodewordsPerBlock: 22, group1Blocks: 2, group1DataCodewords: 38, group2Blocks: 2, group2DataCodewords: 39, alignmentCoords: [6, 24, 42] },
  { version: 9, size: 53, totalDataCodewords: 182, ecCodewordsPerBlock: 22, group1Blocks: 3, group1DataCodewords: 36, group2Blocks: 2, group2DataCodewords: 37, alignmentCoords: [6, 26, 46] },
  { version: 10, size: 57, totalDataCodewords: 216, ecCodewordsPerBlock: 26, group1Blocks: 4, group1DataCodewords: 43, group2Blocks: 1, group2DataCodewords: 44, alignmentCoords: [6, 28, 50] },
  { version: 11, size: 61, totalDataCodewords: 254, ecCodewordsPerBlock: 30, group1Blocks: 1, group1DataCodewords: 50, group2Blocks: 4, group2DataCodewords: 51, alignmentCoords: [6, 30, 54] },
  { version: 12, size: 65, totalDataCodewords: 290, ecCodewordsPerBlock: 22, group1Blocks: 6, group1DataCodewords: 36, group2Blocks: 2, group2DataCodewords: 37, alignmentCoords: [6, 32, 58] },
];

// Galois Field GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const msg = new Uint8Array(data.length + ecCount);
  msg.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = msg[i]!;
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j += 1) {
      msg[i + j]! ^= gfMul(gen[j]!, coef);
    }
  }
  return msg.slice(data.length);
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS_M) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const totalBitsNeeded = 4 + countBits + byteLength * 8;
    if (totalBitsNeeded <= spec.totalDataCodewords * 8) {
      return spec;
    }
  }
  throw new Error("QR payload exceeds maximum supported length (287 bytes).");
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte mode)
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = spec.totalDataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i += 1) bits.push(0);

  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.totalDataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | (bits[i + b] ?? 0);
    }
    codewords[byteIdx++] = val;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.totalDataCodewords) {
    codewords[byteIdx++] = padBytes[padIdx % 2]!;
    padIdx += 1;
  }
  return codewords;
}

function buildFinalBitStream(dataCodewords: Uint8Array, spec: VersionSpec): number[] {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.group1Blocks; i += 1) {
    const blk = dataCodewords.slice(offset, offset + spec.group1DataCodewords);
    offset += spec.group1DataCodewords;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, spec.ecCodewordsPerBlock));
  }

  for (let i = 0; i < spec.group2Blocks; i += 1) {
    const blk = dataCodewords.slice(offset, offset + spec.group2DataCodewords);
    offset += spec.group2DataCodewords;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, spec.ecCodewordsPerBlock));
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(
    spec.group1DataCodewords,
    spec.group2DataCodewords
  );

  for (let col = 0; col < maxDataLen; col += 1) {
    for (const blk of dataBlocks) {
      if (col < blk.length) interleaved.push(blk[col]!);
    }
  }

  for (let col = 0; col < spec.ecCodewordsPerBlock; col += 1) {
    for (const ec of ecBlocks) {
      interleaved.push(ec[col]!);
    }
  }

  const bits: number[] = [];
  for (const cw of interleaved) {
    for (let b = 7; b >= 0; b -= 1) {
      bits.push((cw >>> b) & 1);
    }
  }
  return bits;
}

function computeFormatBits(eccBits: number, maskId: number): number {
  const data = (eccBits << 3) | maskId;
  let rem = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= gen << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const gen = 0b1111100100101;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= gen << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function placeFinderPattern(
  modules: (boolean | null)[][],
  isFunction: boolean[][],
  row: number,
  col: number
) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark =
        inOuter &&
        (dr === 0 ||
          dr === 6 ||
          dc === 0 ||
          dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      modules[r]![c] = dark;
      isFunction[r]![c] = true;
    }
  }
}

function placeAlignmentPattern(
  modules: (boolean | null)[][],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = centerR + dr;
      const c = centerC + dc;
      const dark =
        Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      modules[r]![c] = dark;
      isFunction[r]![c] = true;
    }
  }
}

function shouldMask(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function applyFormatAndVersion(
  matrix: boolean[][],
  spec: VersionSpec,
  maskId: number
) {
  const size = spec.size;
  // ECC Level M indicator = 00
  const fmt = computeFormatBits(0b00, maskId);

  for (let i = 0; i < 15; i += 1) {
    const bit = ((fmt >>> i) & 1) === 1;
    // Copy 1 (top-left): bits 0..5 at (0..5, 8), bit 6 at (7, 8), bit 7 at (8, 8),
    // bit 8 at (8, 7), bits 9..14 at (8, 5..0)
    if (i < 6) {
      matrix[i]![8] = bit;
    } else if (i === 6) {
      matrix[7]![8] = bit;
    } else if (i === 7) {
      matrix[8]![8] = bit;
    } else if (i === 8) {
      matrix[8]![7] = bit;
    } else {
      matrix[8]![14 - i] = bit;
    }

    // Copy 2: bits 0..7 at (8, size-1..size-8), bits 8..14 at (size-7..size-1, 8)
    if (i < 8) {
      matrix[8]![size - 1 - i] = bit;
    } else {
      matrix[size - 15 + i]![8] = bit;
    }
  }

  // Always-dark module
  matrix[4 * spec.version + 9]![8] = true;

  if (spec.version >= 7) {
    const verBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const bit = ((verBits >>> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = (i % 3) + size - 11;
      matrix[r]![c] = bit;
      matrix[c]![r] = bit;
    }
  }
}

function computePenalty(matrix: boolean[][]): number {
  const size = matrix.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in rows/cols
  for (let r = 0; r < size; r += 1) {
    let runColor = matrix[r]![0]!;
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (matrix[r]![c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = matrix[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = matrix[0]![c]!;
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (matrix[r]![c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = matrix[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = matrix[r]![c]!;
      if (
        matrix[r]![c + 1] === color &&
        matrix[r + 1]![c] === color &&
        matrix[r + 1]![c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns
  const matchPattern = (arr: boolean[], start: number, pat: number[]) =>
    pat.every((v, idx) => (arr[start + idx] ? 1 : 0) === v);
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r += 1) {
    const row = matrix[r]!;
    for (let c = 0; c <= size - 11; c += 1) {
      if (matchPattern(row, c, p1) || matchPattern(row, c, p2)) {
        penalty += 40;
      }
    }
  }
  for (let c = 0; c < size; c += 1) {
    const col = matrix.map((row) => row[c]!);
    for (let r = 0; r <= size - 11; r += 1) {
      if (matchPattern(col, r, p1) || matchPattern(col, r, p2)) {
        penalty += 40;
      }
    }
  }

  // Rule 4: Dark ratio
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r]![c]) darkCount += 1;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  const prev5 = Math.floor(Math.abs(percent - 50) / 5);
  penalty += prev5 * 10;

  return penalty;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Buffer.from(text, "utf8");
  const spec = selectVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, spec);
  const bitStream = buildFinalBitStream(dataCodewords, spec);

  const size = spec.size;
  const base: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  // Finder patterns + separators
  placeFinderPattern(base, isFunction, 0, 0);
  placeFinderPattern(base, isFunction, 0, size - 7);
  placeFinderPattern(base, isFunction, size - 7, 0);

  // Alignment patterns
  const coords = spec.alignmentCoords;
  for (const r of coords) {
    for (const c of coords) {
      if (
        (r === 6 && c === 6) ||
        (r === 6 && c === size - 7) ||
        (r === size - 7 && c === 6)
      ) {
        continue;
      }
      placeAlignmentPattern(base, isFunction, r, c);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    base[6]![i] = dark;
    isFunction[6]![i] = true;
    base[i]![6] = dark;
    isFunction[i]![6] = true;
  }

  // Reserve format info + dark module
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      isFunction[8]![i] = true;
      isFunction[i]![8] = true;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunction[8]![i] = true;
    isFunction[i]![8] = true;
  }
  isFunction[4 * spec.version + 9]![8] = true;

  // Reserve version info if v >= 7
  if (spec.version >= 7) {
    for (let r = 0; r < 6; r += 1) {
      for (let c = size - 11; c < size - 8; c += 1) {
        isFunction[r]![c] = true;
        isFunction[c]![r] = true;
      }
    }
  }

  // Place data bits in zigzag
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx;
        if (!isFunction[r]![c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] === 1 : false;
          base[r]![c] = bit;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and pick lowest penalty
  let bestMatrix: boolean[][] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;

  for (let maskId = 0; maskId < 8; maskId += 1) {
    const candidate: boolean[][] = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (__, c) => {
        const val = Boolean(base[r]![c]);
        if (isFunction[r]![c]) return val;
        return shouldMask(maskId, r, c) ? !val : val;
      })
    );
    applyFormatAndVersion(candidate, spec, maskId);
    const penalty = computePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = candidate;
    }
  }

  return bestMatrix!;
}

export function renderQrSvg(
  text: string,
  options: { size?: number; margin?: number } = {}
): string {
  const matrix = generateQrMatrix(text);
  const count = matrix.length;
  const margin = options.margin ?? 4;
  const totalModules = count + margin * 2;
  const pxSize = options.size ?? 240;

  const paths: string[] = [];
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (matrix[r]![c]) {
        paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalModules}" width="${pxSize}" height="${pxSize}" shape-rendering="crispEdges" role="img" aria-label="Google Authenticator QR Code"><rect width="${totalModules}" height="${totalModules}" fill="#ffffff"/><path d="${paths.join("")}" fill="#000000"/></svg>`;
}

export function renderQrTerminal(text: string): string {
  const matrix = generateQrMatrix(text);
  const count = matrix.length;
  const quiet = 3;
  const total = count + quiet * 2;

  const getModule = (r: number, c: number): boolean => {
    const mr = r - quiet;
    const mc = c - quiet;
    if (mr < 0 || mr >= count || mc < 0 || mc >= count) return false;
    return Boolean(matrix[mr]![mc]);
  };

  // Use UTF-8 half-blocks with bright white background and black ink for reliable scanning
  const lines: string[] = [];
  for (let r = 0; r < total; r += 2) {
    let line = "";
    for (let c = 0; c < total; c += 1) {
      const topDark = getModule(r, c);
      const botDark = r + 1 < total ? getModule(r + 1, c) : false;
      if (topDark && botDark) {
        line += "█";
      } else if (topDark && !botDark) {
        line += "▀";
      } else if (!topDark && botDark) {
        line += "▄";
      } else {
        line += " ";
      }
    }
    lines.push(`\x1b[107m\x1b[30m${line}\x1b[0m`);
  }
  return lines.join("\n");
}
