(function (window) {
  "use strict";

  const QR_LEVEL_L = [
    null,
    { data: 19, ec: 7, blocks: 1 },
    { data: 34, ec: 10, blocks: 1 },
    { data: 55, ec: 15, blocks: 1 },
    { data: 80, ec: 20, blocks: 1 },
    { data: 108, ec: 26, blocks: 1 },
    { data: 136, ec: 18, blocks: 2 },
    { data: 156, ec: 20, blocks: 2 },
    { data: 194, ec: 24, blocks: 2 },
    { data: 232, ec: 30, blocks: 2 }
  ];

  const ALIGNMENT_POSITIONS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46]
  ];

  const GF_EXP = new Array(512);
  const GF_LOG = new Array(256);

  for (let value = 1, i = 0; i < 255; i++) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }

  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }

  function gfMul(a, b) {
    return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
  }

  function reedSolomonGenerator(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;

    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }

    return result;
  }

  function reedSolomonRemainder(data, degree) {
    const generator = reedSolomonGenerator(degree);
    const result = new Array(degree).fill(0);

    for (const byte of data) {
      const factor = byte ^ result.shift();
      result.push(0);
      for (let i = 0; i < degree; i++) {
        result[i] ^= gfMul(generator[i], factor);
      }
    }

    return result;
  }

  function appendBits(target, value, length) {
    for (let i = length - 1; i >= 0; i--) {
      target.push((value >>> i) & 1);
    }
  }

  function bitsToBytes(bits) {
    const bytes = [];

    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) {
        byte = (byte << 1) | (bits[i + j] || 0);
      }
      bytes.push(byte);
    }

    return bytes;
  }

  function chooseVersion(bytes) {
    for (let version = 1; version < QR_LEVEL_L.length; version++) {
      const bitLength = 4 + 8 + bytes.length * 8;
      if (Math.ceil((bitLength + 4) / 8) <= QR_LEVEL_L[version].data) {
        return version;
      }
    }

    throw new Error("网址太长，请缩短后再生成二维码。");
  }

  function createDataCodewords(text, version) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const capacity = QR_LEVEL_L[version].data * 8;
    const bits = [];

    appendBits(bits, 0b0100, 4);
    appendBits(bits, bytes.length, 8);
    for (const byte of bytes) appendBits(bits, byte, 8);
    appendBits(bits, 0, Math.min(4, capacity - bits.length));
    while (bits.length % 8) bits.push(0);

    const data = bitsToBytes(bits);
    for (let pad = 0xec; data.length < QR_LEVEL_L[version].data; pad ^= 0xfd) {
      data.push(pad);
    }

    return data;
  }

  function interleaveCodewords(data, version) {
    const info = QR_LEVEL_L[version];
    const dataPerBlock = info.data / info.blocks;
    const dataBlocks = [];
    const ecBlocks = [];

    for (let i = 0; i < info.blocks; i++) {
      const block = data.slice(i * dataPerBlock, (i + 1) * dataPerBlock);
      dataBlocks.push(block);
      ecBlocks.push(reedSolomonRemainder(block, info.ec));
    }

    const result = [];
    for (let i = 0; i < dataPerBlock; i++) {
      for (const block of dataBlocks) result.push(block[i]);
    }
    for (let i = 0; i < info.ec; i++) {
      for (const block of ecBlocks) result.push(block[i]);
    }

    return result;
  }

  function makeMatrix(size) {
    return Array.from({ length: size }, () => new Array(size).fill(false));
  }

  function setModule(modules, reserved, x, y, value, isFunction = true) {
    if (x < 0 || y < 0 || y >= modules.length || x >= modules.length) return;
    modules[y][x] = value;
    if (isFunction) reserved[y][x] = true;
  }

  function drawFinder(modules, reserved, x, y) {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        const dark = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6
          && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
        setModule(modules, reserved, xx, yy, dark);
      }
    }
  }

  function drawAlignment(modules, reserved, cx, cy) {
    if (reserved[cy][cx]) return;

    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const dark = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
        setModule(modules, reserved, cx + dx, cy + dy, dark);
      }
    }
  }

  function drawFunctionPatterns(modules, reserved, version) {
    const size = modules.length;

    drawFinder(modules, reserved, 0, 0);
    drawFinder(modules, reserved, size - 7, 0);
    drawFinder(modules, reserved, 0, size - 7);

    for (let i = 0; i < size; i++) {
      if (!reserved[6][i]) setModule(modules, reserved, i, 6, i % 2 === 0);
      if (!reserved[i][6]) setModule(modules, reserved, 6, i, i % 2 === 0);
    }

    for (const x of ALIGNMENT_POSITIONS[version]) {
      for (const y of ALIGNMENT_POSITIONS[version]) {
        drawAlignment(modules, reserved, x, y);
      }
    }

    setModule(modules, reserved, 8, size - 8, true);
    for (let i = 0; i < 9; i++) {
      setModule(modules, reserved, 8, i, modules[i][8]);
      setModule(modules, reserved, i, 8, modules[8][i]);
    }
    for (let i = 0; i < 8; i++) {
      setModule(modules, reserved, size - 1 - i, 8, false);
      setModule(modules, reserved, 8, size - 1 - i, false);
    }

    if (version >= 7) {
      const bits = getVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setModule(modules, reserved, a, b, bit);
        setModule(modules, reserved, b, a, bit);
      }
    }
  }

  function getBchBits(value, shift, polynomial) {
    let result = value << shift;

    for (let i = Math.floor(Math.log2(result)); i >= shift; i--) {
      if ((result >>> i) & 1) result ^= polynomial << (i - shift);
    }

    return (value << shift) | result;
  }

  function getFormatBits(mask) {
    return getBchBits((1 << 3) | mask, 10, 0x537) ^ 0x5412;
  }

  function getVersionBits(version) {
    return getBchBits(version, 12, 0x1f25);
  }

  function drawFormatBits(modules, mask) {
    const size = modules.length;
    const bits = getFormatBits(mask);
    const positionsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    const positionsB = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8],
      [size - 6, 8], [size - 7, 8], [size - 8, 8], [8, size - 7], [8, size - 6],
      [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
    ];

    for (let i = 0; i < 15; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      const [x1, y1] = positionsA[i];
      const [x2, y2] = positionsB[i];
      modules[y1][x1] = bit;
      modules[y2][x2] = bit;
    }

    modules[size - 8][8] = true;
  }

  function placeData(modules, reserved, codewords) {
    const bits = [];
    for (const byte of codewords) appendBits(bits, byte, 8);

    const size = modules.length;
    let bitIndex = 0;
    let upward = true;

    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right--;
      for (let i = 0; i < size; i++) {
        const y = upward ? size - 1 - i : i;
        for (let dx = 0; dx < 2; dx++) {
          const x = right - dx;
          if (!reserved[y][x] && bitIndex < bits.length) {
            modules[y][x] = bits[bitIndex++] === 1;
          }
        }
      }
      upward = !upward;
    }
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((x * y) % 2 + (x * y) % 3) === 0;
      case 6: return (((x * y) % 2 + (x * y) % 3) % 2) === 0;
      default: return (((x + y) % 2 + (x * y) % 3) % 2) === 0;
    }
  }

  function applyMask(base, reserved, mask) {
    const size = base.length;
    const modules = base.map((row) => row.slice());

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!reserved[y][x] && maskBit(mask, x, y)) modules[y][x] = !modules[y][x];
      }
    }

    drawFormatBits(modules, mask);
    return modules;
  }

  function penaltyScore(modules) {
    const size = modules.length;
    let score = 0;

    for (let y = 0; y < size; y++) {
      let runColor = modules[y][0];
      let runLength = 1;
      for (let x = 1; x < size; x++) {
        if (modules[y][x] === runColor) {
          runLength++;
        } else {
          if (runLength >= 5) score += 3 + runLength - 5;
          runColor = modules[y][x];
          runLength = 1;
        }
      }
      if (runLength >= 5) score += 3 + runLength - 5;
    }

    for (let x = 0; x < size; x++) {
      let runColor = modules[0][x];
      let runLength = 1;
      for (let y = 1; y < size; y++) {
        if (modules[y][x] === runColor) {
          runLength++;
        } else {
          if (runLength >= 5) score += 3 + runLength - 5;
          runColor = modules[y][x];
          runLength = 1;
        }
      }
      if (runLength >= 5) score += 3 + runLength - 5;
    }

    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const color = modules[y][x];
        if (color === modules[y][x + 1] && color === modules[y + 1][x] && color === modules[y + 1][x + 1]) {
          score += 3;
        }
      }
    }

    score += finderLikePenalty(modules);

    const dark = modules.flat().filter(Boolean).length;
    score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;

    return score;
  }

  function finderLikePenalty(modules) {
    const size = modules.length;
    const patternA = [true, false, true, true, true, false, true, false, false, false, false];
    const patternB = [false, false, false, false, true, false, true, true, true, false, true];
    let score = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x <= size - 11; x++) {
        const slice = modules[y].slice(x, x + 11);
        if (matchesPattern(slice, patternA) || matchesPattern(slice, patternB)) score += 40;
      }
    }

    for (let x = 0; x < size; x++) {
      for (let y = 0; y <= size - 11; y++) {
        const slice = Array.from({ length: 11 }, (_, i) => modules[y + i][x]);
        if (matchesPattern(slice, patternA) || matchesPattern(slice, patternB)) score += 40;
      }
    }

    return score;
  }

  function matchesPattern(slice, pattern) {
    return slice.every((value, index) => value === pattern[index]);
  }

  function createQrMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const version = chooseVersion(bytes);
    const size = version * 4 + 17;
    const modules = makeMatrix(size);
    const reserved = makeMatrix(size);
    const data = createDataCodewords(text, version);
    const codewords = interleaveCodewords(data, version);

    drawFunctionPatterns(modules, reserved, version);
    placeData(modules, reserved, codewords);

    let best = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const candidate = applyMask(modules, reserved, mask);
      const score = penaltyScore(candidate);
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    return best;
  }

  window.QrEncoder = {
    createQrMatrix,
    reedSolomonGenerator
  };
})(window);
