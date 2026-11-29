import test from 'node:test';
import assert from 'node:assert/strict';
import { removeBackground, hexToRgb, rgbToHex } from './backgroundRemoval.js';

test('hexToRgb and rgbToHex conversion', () => {
  assert.deepEqual(hexToRgb('#ffffff'), { r: 255, g: 255, b: 255 });
  assert.deepEqual(hexToRgb('#000000'), { r: 0, g: 0, b: 0 });
  assert.equal(rgbToHex(255, 255, 255), '#ffffff');
  assert.equal(rgbToHex(0, 0, 0), '#000000');
});

test('removeBackground removes contiguous background from borders', () => {
  const w = 50;
  const h = 50;
  const data = new Uint8ClampedArray(w * h * 4);

  // Background is white
  data.fill(255);

  // Center 20x20 is dark green (#008000)
  for (let y = 15; y < 35; y++) {
    for (let x = 15; x < 35; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 0;
      data[idx + 1] = 128;
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  const result = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 30,
    feather: 0,
    choke: 0,
    contiguous: true
  });

  // Border should be transparent
  assert.equal(result.data[3], 0, 'Top-left pixel must be transparent');
  assert.equal(result.data[(w - 1) * 4 + 3], 0, 'Top-right pixel must be transparent');

  // Center artwork must remain fully opaque
  const centerIdx = (25 * w + 25) * 4;
  assert.equal(result.data[centerIdx + 3], 255, 'Artwork center must remain opaque');
  assert.equal(result.data[centerIdx + 1], 128, 'Artwork color must be preserved');
});

test('removeBackground contiguous mode protects internal white areas', () => {
  const w = 60;
  const h = 60;
  const data = new Uint8ClampedArray(w * h * 4);

  // Outer background: white
  data.fill(255);

  // Black box ring: 10..50
  for (let y = 10; y < 50; y++) {
    for (let x = 10; x < 50; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  // Inside ring is white (e.g. text or eye): 20..40
  for (let y = 20; y < 40; y++) {
    for (let x = 20; x < 40; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }

  const contiguousResult = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 20,
    feather: 0,
    contiguous: true
  });

  // Outer border is transparent
  assert.equal(contiguousResult.data[3], 0, 'Outer border removed');

  // Inner white is protected!
  const innerIdx = (30 * w + 30) * 4;
  assert.equal(contiguousResult.data[innerIdx + 3], 255, 'Inner white area must be protected in contiguous mode');

  // Knockout global mode deletes inner white as well
  const knockoutResult = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 20,
    feather: 0,
    contiguous: false
  });
  assert.equal(knockoutResult.data[innerIdx + 3], 0, 'Inner white area removed in global knockout mode');
});

test('removeBackground contiguous mode traverses already-transparent border margins and chokes border pixels', () => {
  const w = 10;
  const h = 10;
  const data = new Uint8ClampedArray(w * h * 4);

  // Outer 1px border is already transparent with RGB (0,0,0), while interior background (1..8) is white
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }

  // Opaque red pixel at top border (x=5, y=0) next to transparent border pixels
  const topEdgeIdx = 5 * 4;
  data[topEdgeIdx] = 220;
  data[topEdgeIdx + 1] = 20;
  data[topEdgeIdx + 2] = 20;
  data[topEdgeIdx + 3] = 255;

  const result = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 20,
    feather: 0,
    choke: 1,
    contiguous: true
  });

  // Interior white background connected to transparent margin must be removed
  const innerWhiteIdx = (5 * w + 5) * 4;
  assert.equal(result.data[innerWhiteIdx + 3], 0);

  // Opaque red pixel on top border (y=0) touching transparent neighbors must be choked
  assert.ok(result.data[topEdgeIdx + 3] < 255, 'Border pixel adjacent to transparency should be choked');
});

test('removeBackground ai-subject mode removes multi-tone gradient backgrounds while preserving central subject', () => {
  const w = 60;
  const h = 60;
  const data = new Uint8ClampedArray(w * h * 4);

  // Multi-colored background: top half is sky blue, bottom half is grass green
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (y < 30) {
        data[idx] = 120;
        data[idx + 1] = 180;
        data[idx + 2] = 240;
      } else {
        data[idx] = 60;
        data[idx + 1] = 150;
        data[idx + 2] = 75;
      }
      data[idx + 3] = 255;
    }
  }

  // Central subject (20..40, 20..40) in warm crimson/orange (#e11d48)
  for (let y = 20; y < 40; y++) {
    for (let x = 20; x < 40; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 225;
      data[idx + 1] = 29;
      data[idx + 2] = 72;
      data[idx + 3] = 255;
    }
  }

  const result = removeBackground({ width: w, height: h, data }, {
    mode: 'ai-subject',
    tolerance: 35,
    feather: 5,
    choke: 0
  });

  // Both top sky background and bottom grass background should be removed without picking a single targetColor!
  const skyIdx = (5 * w + 5) * 4;
  const grassIdx = (55 * w + 55) * 4;
  const subjectIdx = (30 * w + 30) * 4;
  assert.equal(result.data[skyIdx + 3], 0, 'Top sky background must be removed');
  assert.equal(result.data[grassIdx + 3], 0, 'Bottom grass background must be removed');
  assert.equal(result.data[subjectIdx + 3], 255, 'Central subject must remain opaque');
});

test('removeBackground defringe eliminates white antialiasing halo around dark artwork without erasing colored outlines', () => {
  const w = 40;
  const h = 40;
  const data = new Uint8ClampedArray(w * h * 4);

  // White background
  data.fill(255);

  // Dark square (12..27) in pure black (#000000)
  for (let y = 12; y <= 27; y++) {
    for (let x = 12; x <= 27; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  // 1px antialiasing halo on top/bottom/left edges in mid-gray (140, 140, 140) — outside tolerance=25 from white!
  for (let x = 11; x <= 28; x++) {
    for (const y of [11, 28]) {
      const idx = (y * w + x) * 4;
      data[idx] = 140;
      data[idx + 1] = 140;
      data[idx + 2] = 140;
      data[idx + 3] = 255;
    }
  }
  for (let y = 12; y <= 27; y++) {
    const leftIdx = (y * w + 11) * 4;
    data[leftIdx] = 140;
    data[leftIdx + 1] = 140;
    data[leftIdx + 2] = 140;
    data[leftIdx + 3] = 255;

    // Right edge (x=28) has an intentional yellow outline (#ffdc00) that must be preserved!
    const rightIdx = (y * w + 28) * 4;
    data[rightIdx] = 255;
    data[rightIdx + 1] = 220;
    data[rightIdx + 2] = 0;
    data[rightIdx + 3] = 255;
  }

  const result = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 25,
    feather: 8,
    choke: 0,
    contiguous: true,
    defringe: true
  });

  // Top halo pixel (x=20, y=11): must be decontaminated to pure black (0,0,0), not gray (140,140,140)
  const topHaloIdx = (11 * w + 20) * 4;
  assert.ok(result.data[topHaloIdx] < 15 && result.data[topHaloIdx + 1] < 15 && result.data[topHaloIdx + 2] < 15,
    'Antialiasing gray halo RGB must be decontaminated to subject color');

  // Intentional yellow outline on right edge (x=28, y=20) must remain opaque and yellow
  const yellowOutlineIdx = (20 * w + 28) * 4;
  assert.equal(result.data[yellowOutlineIdx + 3], 255, 'Intentional colored outline must remain opaque');
  assert.equal(result.data[yellowOutlineIdx], 255, 'Intentional colored outline R must be preserved');
  assert.equal(result.data[yellowOutlineIdx + 1], 220, 'Intentional colored outline G must be preserved');
  assert.equal(result.data[yellowOutlineIdx + 2], 0, 'Intentional colored outline B must be preserved');
});

test('removeBackground choke cleanly erodes 1px border to transparent instead of leaving semi-transparent halo', () => {
  const w = 30;
  const h = 30;
  const data = new Uint8ClampedArray(w * h * 4);
  data.fill(255);

  for (let y = 10; y < 20; y++) {
    for (let x = 10; x < 20; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 20;
      data[idx + 1] = 20;
      data[idx + 2] = 20;
      data[idx + 3] = 255;
    }
  }

  const result = removeBackground({ width: w, height: h, data }, {
    targetColor: '#ffffff',
    tolerance: 25,
    feather: 0,
    choke: 1,
    contiguous: true
  });

  // Outer ring of the 10..19 square (e.g. x=10, y=15) must be eroded cleanly to alpha 0
  const erodedEdgeIdx = (15 * w + 10) * 4;
  assert.equal(result.data[erodedEdgeIdx + 3], 0, 'Choke 1px must cleanly remove the outer border pixel');

  // Inner pixel (x=15, y=15) remains fully opaque
  const centerIdx = (15 * w + 15) * 4;
  assert.equal(result.data[centerIdx + 3], 255, 'Interior artwork must remain opaque');
});
