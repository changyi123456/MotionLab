// MotionLab 3D — Z-axis self-calibration fusion engine.
//
// Model:
//   Camera A views the XZ plane (looks along +Y). Per frame it gives (xA, zA) in real units.
//   Camera B views the YZ plane from +X toward -X. Per frame it gives world (yB, zB)
//   in real units after the image horizontal axis has been flipped during calibration.
//
// Parallax: when an object moves toward a camera (along that camera's optical axis),
// off-axis pixel scale grows. We model this as a per-point perspective effect:
//
//   xA_measured(t), zA_measured(t) = X,Z true values / (1 - alpha * Y_true(t))
//   yB_measured(t), zB_measured(t) = Y,Z true values / (1 - beta  * X_true(t))
//
// Coordinate-frame mismatch between the two videos (slightly different scale / origin
// after independent calibration) is absorbed by an affine alignment of B's Z onto A's:
//   zB_aligned = scale * zB + offset
// The same multiplicative scale is applied to B's horizontal Y measurement before
// solving coupled X/Y parallax; the vertical offset only applies to Z.
//
// Self-calibration solves (alpha, beta, scale, offset) by minimizing the disagreement
// between the two cameras' Z reconstructions. No camera intrinsics, no f, no distance
// to object are needed — the constraint is "both cameras measure the same Z".
//
// Limitation: parallax parameters are only identifiable if the object actually moves
// along the relevant axis. We auto-detect range and skip the fit if motion is too small.

(function (global) {
  'use strict';

  function lerp(xs, ys, xq) {
    if (!xs.length || xq < xs[0] || xq > xs[xs.length - 1]) return NaN;
    let lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= xq) lo = mid; else hi = mid;
    }
    const span = xs[hi] - xs[lo];
    if (span === 0) return ys[lo];
    return ys[lo] + (xq - xs[lo]) / span * (ys[hi] - ys[lo]);
  }

  function linearFit(x, y) {
    const n = x.length;
    if (n < 2) return { a: 1, b: 0 };
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      sx += x[i]; sy += y[i];
      sxx += x[i] * x[i]; sxy += x[i] * y[i];
    }
    const denom = n * sxx - sx * sx;
    if (Math.abs(denom) < 1e-12) return { a: 1, b: sy / n };
    const a = (n * sxy - sx * sy) / denom;
    const b = (sy - a * sx) / n;
    return { a, b };
  }

  function linearFitTwo(x1, x2, y) {
    const n = y.length;
    if (n < 2) return { a: 1, b: 0 };
    let s11 = 0, s12 = 0, s22 = 0, t1 = 0, t2 = 0;
    for (let i = 0; i < n; i++) {
      s11 += x1[i] * x1[i];
      s12 += x1[i] * x2[i];
      s22 += x2[i] * x2[i];
      t1 += x1[i] * y[i];
      t2 += x2[i] * y[i];
    }
    const denom = s11 * s22 - s12 * s12;
    if (Math.abs(denom) < 1e-12) return { a: 1, b: 0 };
    return {
      a: (t1 * s22 - t2 * s12) / denom,
      b: (s11 * t2 - s12 * t1) / denom,
    };
  }

  function slopeFit(x, y) {
    let sxx = 0, sxy = 0;
    for (let i = 0; i < x.length; i++) {
      sxx += x[i] * x[i]; sxy += x[i] * y[i];
    }
    return Math.abs(sxx) < 1e-12 ? 0 : sxy / sxx;
  }

  // Weighted variants of the fits above, used by the Huber IRLS loop.
  function linearFitTwoW(x1, x2, y, w) {
    const n = y.length;
    if (n < 2) return { a: 1, b: 0 };
    let s11 = 0, s12 = 0, s22 = 0, t1 = 0, t2 = 0;
    for (let i = 0; i < n; i++) {
      const wi = w ? w[i] : 1;
      s11 += wi * x1[i] * x1[i];
      s12 += wi * x1[i] * x2[i];
      s22 += wi * x2[i] * x2[i];
      t1 += wi * x1[i] * y[i];
      t2 += wi * x2[i] * y[i];
    }
    const denom = s11 * s22 - s12 * s12;
    if (Math.abs(denom) < 1e-12) return { a: 1, b: 0 };
    return {
      a: (t1 * s22 - t2 * s12) / denom,
      b: (s11 * t2 - s12 * t1) / denom,
    };
  }

  function slopeFitW(x, y, w) {
    let sxx = 0, sxy = 0;
    for (let i = 0; i < x.length; i++) {
      const wi = w ? w[i] : 1;
      sxx += wi * x[i] * x[i];
      sxy += wi * x[i] * y[i];
    }
    return Math.abs(sxx) < 1e-12 ? 0 : sxy / sxx;
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((p, q) => p - q);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
  }

  // Huber IRLS weights from the current z-residuals (improvement #2):
  // points beyond 1.345 * robust-sigma get down-weighted, so a few bad
  // auto-track frames cannot drag the calibration parameters.
  function huberWeights(r) {
    const med = median(r);
    const sigma = 1.4826 * median(r.map(v => Math.abs(v - med)));
    const n = r.length;
    const w = new Array(n).fill(1);
    if (!(sigma > 1e-12)) return w;
    const delta = 1.345 * sigma;
    for (let i = 0; i < n; i++) {
      const ar = Math.abs(r[i] - med);
      if (ar > delta) w[i] = delta / ar;
    }
    return w;
  }

  // Cubic Hermite interpolation with finite-difference (Catmull-Rom style)
  // tangents (improvement #4). Linear interpolation flattens a curved
  // trajectory by |a| dt^2 / 8 on every resampled point; cubic reduces that
  // systematic bias to O(dt^4). Falls back to linear on boundary segments.
  function cubicInterp(xs, ys, xq) {
    const n = xs.length;
    if (!n || xq < xs[0] || xq > xs[n - 1]) return NaN;
    if (n < 4) return lerp(xs, ys, xq);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= xq) lo = mid; else hi = mid;
    }
    const h = xs[hi] - xs[lo];
    if (h === 0) return ys[lo];
    if (lo === 0 || hi === n - 1) return lerp(xs, ys, xq);
    const mLo = (ys[hi] - ys[lo - 1]) / (xs[hi] - xs[lo - 1]);
    const mHi = (ys[hi + 1] - ys[lo]) / (xs[hi + 1] - xs[lo]);
    const s = (xq - xs[lo]) / h;
    const s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * ys[lo]
         + (s3 - 2 * s2 + s) * h * mLo
         + (-2 * s3 + 3 * s2) * ys[hi]
         + (s3 - s2) * h * mHi;
  }

  function isUniform(times) {
    if (times.length < 3) return true;
    const dt0 = times[1] - times[0];
    if (!(dt0 > 0)) return false;
    for (let i = 2; i < times.length; i++) {
      if (Math.abs((times[i] - times[i - 1]) - dt0) > 0.01 * dt0) return false;
    }
    return true;
  }

  // Savitzky-Golay derivatives (quadratic fit, window 7) on a uniform grid
  // (improvement #3). Central differences amplify position noise by
  // sqrt(2)/(2 dt); the SG window cuts velocity noise ~1.9x and computes
  // acceleration directly from positions instead of double-differencing.
  // Edges (first/last 3 points) fall back to finite differences.
  function sgFirstDeriv(values, times) {
    const n = values.length;
    const out = derive(values, times);
    if (n < 7) return out;
    const dt = times[1] - times[0];
    for (let i = 3; i < n - 3; i++) {
      let s = 0;
      for (let k = -3; k <= 3; k++) s += k * values[i + k];
      out[i] = s / (28 * dt);
    }
    return out;
  }

  function sgSecondDeriv(values, times) {
    const n = values.length;
    const v = derive(values, times);
    const out = derive(v, times);
    if (n < 7) return out;
    const dt = times[1] - times[0];
    const c = [5, 0, -3, -4, -3, 0, 5];
    for (let i = 3; i < n - 3; i++) {
      let s = 0;
      for (let k = -3; k <= 3; k++) s += c[k + 3] * values[i + k];
      out[i] = s / (42 * dt * dt);
    }
    return out;
  }

  function rms(arr) {
    if (!arr.length) return 0;
    let s = 0;
    for (const v of arr) s += v * v;
    return Math.sqrt(s / arr.length);
  }

  function range(arr) {
    if (!arr.length) return 0;
    let lo = arr[0], hi = arr[0];
    for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return hi - lo;
  }

  function correlation(a, b) {
    const n = Math.min(a.length, b.length);
    if (n < 2) return 0;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) {
      const xa = a[i] - ma;
      const xb = b[i] - mb;
      num += xa * xb;
      da += xa * xa;
      db += xb * xb;
    }
    const denom = Math.sqrt(da * db);
    return denom > 0 ? num / denom : 0;
  }

  function safeDenominator(v) {
    if (!Number.isFinite(v)) return 1;
    if (Math.abs(v) < 1e-9) return v < 0 ? -1e-9 : 1e-9;
    return v;
  }

  // Solve the coupled perspective equations for true X/Y:
  //   xMeasured = X / (1 - alpha * Y)
  //   yMeasured = Y / (1 - beta  * X)
  function solveCoupledXY(xMeasured, yMeasured, alpha, beta) {
    const denom = safeDenominator(1 - alpha * beta * xMeasured * yMeasured);
    const X = xMeasured * (1 - alpha * yMeasured) / denom;
    const Y = yMeasured * (1 - beta * xMeasured) / denom;
    const depthA = safeDenominator(1 - alpha * Y);
    const depthB = safeDenominator(1 - beta * X);
    return {
      X,
      Y,
      depthA,
      depthB,
      corrA: 1 / depthA,
      corrB: 1 / depthB,
    };
  }

  function derive(values, times) {
    const n = values.length;
    const out = new Array(n).fill(0);
    if (n < 2) return out;
    for (let i = 1; i < n - 1; i++) {
      const dt = times[i + 1] - times[i - 1];
      out[i] = dt > 0 ? (values[i + 1] - values[i - 1]) / dt : 0;
    }
    out[0] = (values[1] - values[0]) / (times[1] - times[0] || 1);
    out[n - 1] = (values[n - 1] - values[n - 2]) / (times[n - 1] - times[n - 2] || 1);
    return out;
  }

  // trackA: [{t, x, z}], trackB: [{t, y, z}], both pre-calibrated to real units (m, s).
  function fuse(trackA, trackB, opts) {
    const maxIter = (opts && opts.maxIter) || 2000;
    const tolerance = (opts && opts.tolerance) || 1e-7;
    const motionThreshold = (opts && opts.motionThreshold) || 0.01; // 1 cm
    const en = opts && opts.lang === 'en';

    if (!trackA || trackA.length < 2) return { ok: false, message: en ? 'Camera A track too short (need ≥ 2 points)' : '相機 A 軌跡資料不足(至少 2 點)' };
    if (!trackB || trackB.length < 2) return { ok: false, message: en ? 'Camera B track too short (need ≥ 2 points)' : '相機 B 軌跡資料不足(至少 2 點)' };

    const trackA_sorted = [...trackA].sort((p, q) => p.t - q.t);
    const trackB_sorted = [...trackB].sort((p, q) => p.t - q.t);

    const tA_min = trackA_sorted[0].t, tA_max = trackA_sorted[trackA_sorted.length - 1].t;
    const tB_min = trackB_sorted[0].t, tB_max = trackB_sorted[trackB_sorted.length - 1].t;
    const t_lo = Math.max(tA_min, tB_min);
    const t_hi = Math.min(tA_max, tB_max);
    if (t_hi <= t_lo) {
      return { ok: false, message: en ? 'The two views do not overlap in time; check sync frames and FPS' : '兩個視角時間範圍沒有重疊,請檢查同步幀與 FPS' };
    }

    const dtA = (tA_max - tA_min) / Math.max(1, trackA_sorted.length - 1);
    const dtB = (tB_max - tB_min) / Math.max(1, trackB_sorted.length - 1);
    const dt = Math.max(dtA, dtB) || 1 / 30;
    const N = Math.max(2, Math.floor((t_hi - t_lo) / dt) + 1);
    const t_grid = [];
    for (let i = 0; i < N; i++) t_grid.push(t_lo + i * dt);

    const tA = trackA_sorted.map(p => p.t);
    const xA_arr = trackA_sorted.map(p => p.x);
    const zA_arr = trackA_sorted.map(p => p.z);
    const tB = trackB_sorted.map(p => p.t);
    const yB_arr = trackB_sorted.map(p => p.y);
    const zB_arr = trackB_sorted.map(p => p.z);

    const planeMode = !!(opts && opts.planeMode);
    const fitSyncOffset = !(opts && opts.fitSyncOffset === false);

    // Resample both tracks onto the common grid. Camera B's clock can be
    // shifted by a sub-frame offset tau (improvement #1); cubic Hermite
    // interpolation (improvement #4) avoids the systematic flattening that
    // linear interpolation applies to curved trajectories.
    function buildSamples(tau) {
      const xA = [], zA = [], yB = [], zB = [], t_v = [];
      for (const t of t_grid) {
        const x = cubicInterp(tA, xA_arr, t);
        const za = cubicInterp(tA, zA_arr, t);
        const y = cubicInterp(tB, yB_arr, t - tau);
        const zb = cubicInterp(tB, zB_arr, t - tau);
        if (Number.isFinite(x) && Number.isFinite(za) && Number.isFinite(y) && Number.isFinite(zb)) {
          xA.push(x); zA.push(za); yB.push(y); zB.push(zb); t_v.push(t);
        }
      }
      if (xA.length < 4) return null;
      return { xA, zA, yB, zB, t_v };
    }

    if (!buildSamples(0)) {
      return { ok: false, message: en ? 'Fewer than 4 common valid frames; cannot fuse' : '共同有效幀數 < 4,無法融合' };
    }

    function solveForSamples(S) {
    const { xA, zA, yB, zB, t_v } = S;
    const yRange = range(yB);
    const xRange = range(xA);
    const naturalFitAlpha = yRange > motionThreshold;
    const naturalFitBeta = xRange > motionThreshold;
    const xyCorrelation = correlation(xA, yB);

    function solveOnce(fitAlpha, fitBeta, fitModel) {
      let alpha = 0, beta = 0, a = 1, b = 0;
      let iter = 0;
      let converged = false;
      // Huber IRLS weights (improvement #2): start uniform, re-estimated
      // from the z-residuals every iteration, so outlier frames lose their
      // grip on (alpha, beta, a, b) as the solution settles.
      let wts = new Array(xA.length).fill(1);

      for (iter = 0; iter < maxIter; iter++) {
        const alpha_old = alpha, beta_old = beta, a_old = a, b_old = b;
        let xy = xA.map((x, i) => solveCoupledXY(x, a * yB[i], alpha, beta));

        const u_corr = zA.map((u, i) => u / xy[i].corrA);
        const v_coeff = zB.map((v, i) => v / xy[i].corrB);
        const b_coeff = xy.map(p => 1 / p.corrB);
        const fit_ab = linearFitTwoW(v_coeff, b_coeff, u_corr, wts);
        a = fit_ab.a;
        b = fit_ab.b;

        xy = xA.map((x, i) => solveCoupledXY(x, a * yB[i], alpha, beta));
        const zA_c = zA.map((u, i) => u / xy[i].corrA);
        const zB_a = zB.map((v, i) => (a * v + b) / xy[i].corrB);
        const Z_est = zA_c.map((zc, i) => 0.5 * (zc + zB_a[i]));

        wts = huberWeights(zA_c.map((zc, i) => zc - zB_a[i]));

        if (fitAlpha) {
          const lhs = zA.map((u, i) => u - Z_est[i]);
          const xVar = zA.map((u, i) => u * xy[i].Y);
          alpha = slopeFitW(xVar, lhs, wts);
        }
        if (fitBeta) {
          const alignedB = zB.map(v => a * v + b);
          const lhs = alignedB.map((v, i) => v - Z_est[i]);
          const xVar = alignedB.map((v, i) => v * xy[i].X);
          beta = slopeFitW(xVar, lhs, wts);
        }

        const delta = Math.abs(alpha - alpha_old) + Math.abs(beta - beta_old)
                    + Math.abs(a - a_old) + Math.abs(b - b_old);
        if (delta < tolerance) { converged = true; iter++; break; }
      }

      const fused = [];
      for (let i = 0; i < t_v.length; i++) {
        const u = zA[i], v = zB[i];
        const yB_aligned = a * yB[i];
        const xy = solveCoupledXY(xA[i], yB_aligned, alpha, beta);
        const corrA = xy.corrA;
        const corrB = xy.corrB;
        const zA_c = u / corrA;
        const zB_c = (a * v + b) / corrB;
        const Z = 0.5 * (zA_c + zB_c);
        const X = xy.X;
        const Y = xy.Y;
        fused.push({
          t: t_v[i],
          X, Y, Z,
          xA_raw: xA[i], zA_raw: u, yB_raw: yB[i], yB_aligned, zB_raw: v,
          depthA: xy.depthA, depthB: xy.depthB,
          zA_corr: zA_c, zB_corr: zB_c,
          z_resid: zA_c - zB_c,
        });
      }

      const times = fused.map(f => f.t);
      const Xarr = fused.map(f => f.X);
      const Yarr = fused.map(f => f.Y);
      const Zarr = fused.map(f => f.Z);
      // Improvement #3: Savitzky-Golay derivatives on a uniform grid;
      // acceleration comes straight from positions (one SG pass) instead
      // of double-differencing. Non-uniform grids fall back to finite
      // differences.
      const uniform = isUniform(times);
      const vx = uniform ? sgFirstDeriv(Xarr, times) : derive(Xarr, times);
      const vy = uniform ? sgFirstDeriv(Yarr, times) : derive(Yarr, times);
      const vz = uniform ? sgFirstDeriv(Zarr, times) : derive(Zarr, times);
      const ax = uniform ? sgSecondDeriv(Xarr, times) : derive(vx, times);
      const ay = uniform ? sgSecondDeriv(Yarr, times) : derive(vy, times);
      const az = uniform ? sgSecondDeriv(Zarr, times) : derive(vz, times);
      for (let i = 0; i < fused.length; i++) {
        fused[i].vx = vx[i]; fused[i].vy = vy[i]; fused[i].vz = vz[i];
        fused[i].speed = Math.hypot(vx[i], vy[i], vz[i]);
        fused[i].ax = ax[i]; fused[i].ay = ay[i]; fused[i].az = az[i];
        fused[i].accel = Math.hypot(ax[i], ay[i], az[i]);
      }

      return {
        ok: true,
        fused,
        params: { alpha, beta, scale: a, offset: b },
        quality: {
          commonFrames: t_v.length,
          residRMS: rms(fused.map(f => f.z_resid)),
          iterations: iter,
          converged,
          fitAlpha, fitBeta,
          fitModel,
          planeMode,
          xyCorrelation,
          xRange, yRange,
          zRangeA: range(zA),
          zRangeB: range(zB),
          minDepthA: Math.min(...fused.map(f => f.depthA)),
          minDepthB: Math.min(...fused.map(f => f.depthB)),
          dt,
        },
      };
    }

    if (planeMode) {
      const candidates = [
        solveOnce(naturalFitAlpha, false, 'alpha-only'),
        solveOnce(false, naturalFitBeta, 'beta-only'),
        solveOnce(false, false, 'no-parallax'),
      ];
      function score(result) {
        const q = result.quality;
        const p = result.params;
        const mag = Math.abs(p.alpha) + Math.abs(p.beta);
        const excessive = Math.max(0, Math.abs(p.alpha) - 1) + Math.max(0, Math.abs(p.beta) - 1);
        let s = q.residRMS + 0.02 * mag + 0.03 * excessive;
        if (!q.converged) s += 0.005;
        if (q.minDepthA < 0.5 || q.minDepthB < 0.5) s += 0.02;
        return s;
      }
      for (const c of candidates) c.quality.modelScore = score(c);
      candidates.sort((a, b) => a.quality.modelScore - b.quality.modelScore);
      const best = candidates[0];
      best.quality.candidateScores = candidates.map(c => ({
        model: c.quality.fitModel,
        score: c.quality.modelScore,
        residRMS: c.quality.residRMS,
        alpha: c.params.alpha,
        beta: c.params.beta,
        scale: c.params.scale,
        offset: c.params.offset,
        converged: c.quality.converged,
      }));
      return best;
    }

    return solveOnce(naturalFitAlpha, naturalFitBeta, 'self-calibration');
    }

    // ---- Sub-frame sync offset search (improvement #1) ----
    // Integer-frame sync leaves up to half a frame of clock offset between
    // the two cameras; for fast motion that alone produces a systematic
    // z-residual of v_z * tau. We refine tau over +/- one frame with a
    // golden-section search on the residual RMS. tau = 0 is always
    // evaluated first, so the result can never be worse than before.
    function resid(r) { return r && r.ok ? r.quality.residRMS : Infinity; }
    let best = null;
    function evalTau(tau) {
      const S = buildSamples(tau);
      if (!S) return null;
      const r = solveForSamples(S);
      r.params.syncOffset = tau;
      r.quality.syncOffset = tau;
      if (!best || resid(r) < resid(best)) best = r;
      return r;
    }
    evalTau(0);
    if (fitSyncOffset) {
      const phi = (Math.sqrt(5) - 1) / 2;
      let lo = -dt, hi = dt;
      let c = hi - phi * (hi - lo);
      let d2 = lo + phi * (hi - lo);
      let fc = evalTau(c);
      let fd = evalTau(d2);
      for (let k = 0; k < 10; k++) {
        if (resid(fc) < resid(fd)) {
          hi = d2; d2 = c; fd = fc;
          c = hi - phi * (hi - lo);
          fc = evalTau(c);
        } else {
          lo = c; c = d2; fc = fd;
          d2 = lo + phi * (hi - lo);
          fd = evalTau(d2);
        }
      }
    }
    return best;
  }

  // Language-aware fusion report. lang: 'zh' (default) or 'en'.
  function summary(result, lang) {
    if (!result || !result.ok) return result?.message || 'fusion not run';
    const en = lang === 'en';
    const { params, quality } = result;
    const lines = [];
    lines.push(en ? `Common valid frames: ${quality.commonFrames}` : `共同有效幀: ${quality.commonFrames}`);
    lines.push(en
      ? `Iterations: ${quality.iterations} ${quality.converged ? '(converged)' : '(not converged)'}`
      : `迭代: ${quality.iterations} 次 ${quality.converged ? '(收斂)' : '(未收斂)'}`);
    if (Number.isFinite(quality.syncOffset)) {
      lines.push(en
        ? `Sub-frame sync offset τ: ${(quality.syncOffset * 1000).toFixed(2)} ms`
        : `亞幀同步偏移 τ: ${(quality.syncOffset * 1000).toFixed(2)} ms`);
    }
    lines.push(en
      ? `α (Cam A parallax): ${params.alpha.toExponential(3)}${quality.fitAlpha ? '' : ' [Y motion < 1cm, skipped]'}`
      : `α (相機 A 視差): ${params.alpha.toExponential(3)}${quality.fitAlpha ? '' : ' [Y 移動 < 1cm,跳過]'}`);
    lines.push(en
      ? `β (Cam B parallax): ${params.beta.toExponential(3)}${quality.fitBeta ? '' : ' [X motion < 1cm, skipped]'}`
      : `β (相機 B 視差): ${params.beta.toExponential(3)}${quality.fitBeta ? '' : ' [X 移動 < 1cm,跳過]'}`);
    if (quality.planeMode) {
      lines.push(en
        ? `Approx. 2D plane mode: ${quality.fitModel || 'conservative'} (X/Y correlation ${quality.xyCorrelation.toFixed(3)})`
        : `近似 2D 平面模式: ${quality.fitModel || 'conservative'} (X/Y 相關 ${quality.xyCorrelation.toFixed(3)})`);
    }
    lines.push(en
      ? `Z alignment scale = ${params.scale.toFixed(4)}, offset = ${params.offset.toFixed(4)} m`
      : `Z 對齊 scale = ${params.scale.toFixed(4)}, offset = ${params.offset.toFixed(4)} m`);
    lines.push(en
      ? `Z residual RMS: ${(quality.residRMS * 1000).toFixed(2)} mm`
      : `Z 殘差 RMS: ${(quality.residRMS * 1000).toFixed(2)} mm`);
    if (Math.abs(params.alpha) > 1.0) lines.push(en
      ? `⚠ |α| > 1.0 — large parallax correction; cameras may be too close or axes misaligned`
      : `⚠ |α| > 1.0,視差校正幅度大,可能拍攝距離過近或軸偏差較大`);
    if (Math.abs(params.beta) > 1.0) lines.push(en ? `⚠ |β| > 1.0 — same as above` : `⚠ |β| > 1.0,同上`);
    if (quality.minDepthA < 0.5) lines.push(en
      ? `⚠ Cam A minimum depth factor too low; perspective correction may be unstable`
      : `⚠ 相機 A 最小深度倍率過低,透視校正可能不穩`);
    if (quality.minDepthB < 0.5) lines.push(en
      ? `⚠ Cam B minimum depth factor too low; perspective correction may be unstable`
      : `⚠ 相機 B 最小深度倍率過低,透視校正可能不穩`);
    if (Math.abs(params.scale - 1) > 0.05) lines.push(en
      ? `⚠ scale deviates from 1 by > 5%; the two cameras' scale calibrations may disagree`
      : `⚠ scale 偏離 1 超過 5%,兩部相機比例尺校正可能不一致`);
    return lines.join('\n');
  }

  global.MotionLab3DFusion = { fuse, summary };
})(typeof window !== 'undefined' ? window : globalThis);
