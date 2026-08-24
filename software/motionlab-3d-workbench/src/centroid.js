// MotionLab 3D — click-to-centroid snapping.
//
// Inspired by DLTdv8a's click2centroid.m (Ty Hedrick): take a click,
// extract a small ROI, threshold, find the best blob, return its
// intensity-weighted centroid for sub-pixel accuracy.
//
// v2 improvements over the original implementation:
//   - Local contrast stretch (instead of mean-shift "detrend", which
//     clipped the histogram and distorted the Otsu threshold).
//   - Blob selection prefers the blob that CONTAINS the click, then
//     scores candidates by distance + shape (compactness), so a large
//     background region whose centroid happens to fall near the click
//     no longer beats the actual small marker.
//   - Centroid weights are background-subtracted (|gray - threshold|),
//     which removes the bias the flat background level added to the
//     sub-pixel position.
//
// Modes:
//   'bright' — find the brightest blob (e.g. orange ball on dark bg)
//   'dark'   — find the darkest blob  (e.g. black marker on light bg)
//   'auto'   — try both; pick the better-scoring result

(function (global) {
  'use strict';

  function otsu(gray) {
    const hist = new Array(256).fill(0);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
    const total = gray.length;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, maxVar = 0, threshold = 0;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const v = wB * wF * (mB - mF) * (mB - mF);
      if (v > maxVar) { maxVar = v; threshold = t; }
    }
    return threshold;
  }

  function labelComponents(binary, w, h) {
    const labels = new Int32Array(w * h);
    const sizes = [0];
    const stack = new Int32Array(w * h);
    let next = 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!binary[i] || labels[i]) continue;
        const lbl = next++;
        let sp = 0;
        stack[sp++] = i;
        let size = 0;
        while (sp > 0) {
          const j = stack[--sp];
          if (labels[j] || !binary[j]) continue;
          labels[j] = lbl;
          size++;
          const jx = j % w;
          const jy = (j - jx) / w;
          if (jx > 0 && !labels[j - 1] && binary[j - 1]) stack[sp++] = j - 1;
          if (jx < w - 1 && !labels[j + 1] && binary[j + 1]) stack[sp++] = j + 1;
          if (jy > 0 && !labels[j - w] && binary[j - w]) stack[sp++] = j - w;
          if (jy < h - 1 && !labels[j + w] && binary[j + w]) stack[sp++] = j + w;
        }
        sizes.push(size);
      }
    }
    return { labels, sizes };
  }

  // Linear contrast stretch to the full 0-255 range. Unlike a mean shift,
  // this genuinely improves Otsu separation on low-contrast ROIs and never
  // clips/distorts the histogram shape.
  function contrastStretch(gray) {
    let lo = 255, hi = 0;
    for (let i = 0; i < gray.length; i++) {
      const v = gray[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (hi - lo < 8) return null; // essentially flat ROI — nothing to snap to
    const out = new Uint8ClampedArray(gray.length);
    const scale = 255 / (hi - lo);
    for (let i = 0; i < gray.length; i++) out[i] = (gray[i] - lo) * scale;
    return out;
  }

  function weightedCentroid(weights, labels, targetLbl, w, x0, y0) {
    let sw = 0, swx = 0, swy = 0;
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] !== targetLbl) continue;
      const wgt = weights[i];
      if (wgt <= 0) continue;
      sw += wgt;
      const ix = i % w;
      const iy = (i - ix) / w;
      swx += wgt * ix;
      swy += wgt * iy;
      if (ix < xMin) xMin = ix;
      if (ix > xMax) xMax = ix;
      if (iy < yMin) yMin = iy;
      if (iy > yMax) yMax = iy;
    }
    if (sw === 0) return null;
    return {
      x: x0 + swx / sw,
      y: y0 + swy / sw,
      width: xMax - xMin + 1,
      height: yMax - yMin + 1,
    };
  }

  // ctx2d: 2D context of the FULL-resolution image canvas
  // cx, cy: click in image coords
  // r: search half-width in pixels
  // mode: 'bright' | 'dark' | 'auto'
  function snap(ctx2d, cx, cy, r, mode) {
    const imgW = ctx2d.canvas.width;
    const imgH = ctx2d.canvas.height;
    const x0 = Math.max(0, Math.round(cx - r));
    const y0 = Math.max(0, Math.round(cy - r));
    const x1 = Math.min(imgW - 1, Math.round(cx + r));
    const y1 = Math.min(imgH - 1, Math.round(cy + r));
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (w < 5 || h < 5) return null;

    const data = ctx2d.getImageData(x0, y0, w, h).data;
    const grayRaw = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < grayRaw.length; i++, j += 4) {
      grayRaw[i] = (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) | 0;
    }

    const gray = contrastStretch(grayRaw);
    if (!gray) return null;
    const t = otsu(gray);

    const roiArea = w * h;
    const clickLocalX = Math.round(cx - x0);
    const clickLocalY = Math.round(cy - y0);
    const clickIdx = Math.min(h - 1, Math.max(0, clickLocalY)) * w
                   + Math.min(w - 1, Math.max(0, clickLocalX));

    function findBlob(wantBright) {
      const bin = new Uint8Array(gray.length);
      // Background-subtracted weights: pixels barely past the threshold
      // contribute little; strong signal dominates the sub-pixel centroid.
      const weights = new Float32Array(gray.length);
      for (let i = 0; i < gray.length; i++) {
        if (wantBright) {
          bin[i] = gray[i] > t ? 1 : 0;
          weights[i] = bin[i] ? gray[i] - t : 0;
        } else {
          bin[i] = gray[i] <= t ? 1 : 0;
          weights[i] = bin[i] ? t - gray[i] + 1 : 0;
        }
      }
      const { labels, sizes } = labelComponents(bin, w, h);
      const clickLbl = labels[clickIdx] || 0;

      let best = null;
      for (let l = 1; l < sizes.length; l++) {
        const sz = sizes[l];
        if (sz < 4) continue;                 // noise specks
        if (sz > roiArea * 0.5) continue;     // background-sized region
        const c = weightedCentroid(weights, labels, l, w, x0, y0);
        if (!c) continue;
        const dist = Math.hypot(c.x - cx, c.y - cy);
        if (dist > r) continue;               // centroid escaped the ROI
        c.size = sz;
        c.compactness = sz / Math.max(1, c.width * c.height);
        c.distFromClick = dist;
        c.mode = wantBright ? 'bright' : 'dark';
        // Score: containing the click is the strongest cue; otherwise
        // distance, softened by shape (compact round markers score better
        // than straggly background fragments at equal distance).
        c.score = (l === clickLbl ? 0 : dist) + (1 - c.compactness) * 0.5 * r;
        if (!best || c.score < best.score) best = c;
      }
      return best;
    }

    if (mode === 'bright') return findBlob(true);
    if (mode === 'dark')   return findBlob(false);
    const a = findBlob(true);
    const b = findBlob(false);
    if (!a) return b;
    if (!b) return a;
    return a.score <= b.score ? a : b;
  }

  global.MotionLabCentroid = { snap, otsu, labelComponents };
  global.MotionLab3DCentroid = global.MotionLabCentroid;
})(typeof window !== 'undefined' ? window : globalThis);
