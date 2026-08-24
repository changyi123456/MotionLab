// MotionLab 3D — pure-Canvas 3D trajectory plotter.
// Right-handed: +X right, +Y forward (into screen by default), +Z up.
// Camera orbits around the data centroid via yaw (Y axis) and pitch (X axis).

(function (global) {
  'use strict';

  function createPlot3D(canvas) {
    const ctx = canvas.getContext('2d');
    const state = {
      points: [],
      yaw: -0.6,
      pitch: 0.5,
      zoom: 1.0,
      dragging: false,
      lastX: 0, lastY: 0,
      showPoints: true,
      showLine: true,
      showAxes: true,
      bg: getComputedStyle(canvas).backgroundColor || '#f6f8fb',
      fg: getComputedStyle(canvas).color || '#1d2733',
      bounds: null,
      hover: -1,
    };

    function setData(pts) {
      state.points = pts || [];
      state.bounds = computeBounds(state.points);
      render();
    }

    function computeBounds(pts) {
      if (!pts.length) return null;
      let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, zMin = Infinity, zMax = -Infinity;
      for (const p of pts) {
        if (p.X < xMin) xMin = p.X; if (p.X > xMax) xMax = p.X;
        if (p.Y < yMin) yMin = p.Y; if (p.Y > yMax) yMax = p.Y;
        if (p.Z < zMin) zMin = p.Z; if (p.Z > zMax) zMax = p.Z;
      }
      const cx = (xMin + xMax) / 2, cy = (yMin + yMax) / 2, cz = (zMin + zMax) / 2;
      const span = Math.max(xMax - xMin, yMax - yMin, zMax - zMin) || 1;
      return { xMin, xMax, yMin, yMax, zMin, zMax, cx, cy, cz, span };
    }

    function project(p, view) {
      const { cx, cy, cz, span } = view.bounds;
      const sx = (p.X - cx) / span;
      const sy = (p.Y - cy) / span;
      const sz = (p.Z - cz) / span;
      const cy_ = Math.cos(view.yaw), sy_ = Math.sin(view.yaw);
      const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
      const x1 = cy_ * sx - sy_ * sy;
      const z1 = sy_ * sx + cy_ * sy;
      const y2 = cp * sz - sp * z1;
      const z2 = sp * sz + cp * z1;
      const scale = Math.min(view.W, view.H) * 0.42 * view.zoom;
      return {
        sx: view.W / 2 + x1 * scale,
        sy: view.H / 2 - y2 * scale,
        depth: z2,
      };
    }

    function drawAxes(view) {
      if (!state.showAxes) return;
      const { cx, cy, cz, span } = view.bounds;
      const L = span / 2 * 1.15;
      const axes = [
        { from: { X: cx - L, Y: cy, Z: cz }, to: { X: cx + L, Y: cy, Z: cz }, color: '#d04848', label: 'X' },
        { from: { X: cx, Y: cy - L, Z: cz }, to: { X: cx, Y: cy + L, Z: cz }, color: '#48a048', label: 'Y' },
        { from: { X: cx, Y: cy, Z: cz - L }, to: { X: cx, Y: cy, Z: cz + L }, color: '#3878d8', label: 'Z' },
      ];
      ctx.lineWidth = 1.5;
      ctx.font = '12px monospace';
      for (const ax of axes) {
        const a = project(ax.from, view);
        const b = project(ax.to, view);
        ctx.strokeStyle = ax.color;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        ctx.fillStyle = ax.color;
        ctx.fillText(ax.label, b.sx + 4, b.sy + 4);
      }

      const grid = state.fg.startsWith('rgb') ? state.fg : '#999';
      ctx.strokeStyle = withAlpha(grid, 0.18);
      ctx.lineWidth = 0.6;
      const N = 4;
      for (let i = -N; i <= N; i++) {
        const t = (i / N) * L;
        const a1 = project({ X: cx + t, Y: cy - L, Z: cz }, view);
        const b1 = project({ X: cx + t, Y: cy + L, Z: cz }, view);
        const a2 = project({ X: cx - L, Y: cy + t, Z: cz }, view);
        const b2 = project({ X: cx + L, Y: cy + t, Z: cz }, view);
        ctx.beginPath(); ctx.moveTo(a1.sx, a1.sy); ctx.lineTo(b1.sx, b1.sy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(a2.sx, a2.sy); ctx.lineTo(b2.sx, b2.sy); ctx.stroke();
      }
    }

    function withAlpha(color, alpha) {
      const m = color.match(/^rgba?\(([^)]+)\)$/);
      if (m) {
        const parts = m[1].split(',').map(s => s.trim());
        return `rgba(${parts[0]},${parts[1]},${parts[2]},${alpha})`;
      }
      if (color.startsWith('#')) {
        const r = parseInt(color.slice(1, 3), 16);
        const g = parseInt(color.slice(3, 5), 16);
        const b = parseInt(color.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${alpha})`;
      }
      return color;
    }

    function drawTrajectory(view) {
      if (!state.points.length) return;
      const projected = state.points.map(p => ({ ...project(p, view), p }));

      if (state.showLine && projected.length >= 2) {
        ctx.lineWidth = 1.6;
        for (let i = 1; i < projected.length; i++) {
          const a = projected[i - 1], b = projected[i];
          const t = i / (projected.length - 1);
          ctx.strokeStyle = `hsl(${220 - t * 180}, 70%, 50%)`;
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }

      if (state.showPoints) {
        for (let i = 0; i < projected.length; i++) {
          const pp = projected[i];
          const t = i / Math.max(1, projected.length - 1);
          ctx.fillStyle = `hsl(${220 - t * 180}, 80%, 45%)`;
          ctx.beginPath();
          ctx.arc(pp.sx, pp.sy, i === state.hover ? 4.5 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (state.hover >= 0 && state.hover < projected.length) {
        const pp = projected[state.hover];
        const p = pp.p;
        ctx.fillStyle = state.fg;
        ctx.font = '11px monospace';
        const text = `t=${p.t.toFixed(3)}s  X=${p.X.toFixed(3)}  Y=${p.Y.toFixed(3)}  Z=${p.Z.toFixed(3)}`;
        const w = ctx.measureText(text).width;
        ctx.fillStyle = withAlpha(state.bg, 0.85);
        ctx.fillRect(pp.sx + 8, pp.sy - 18, w + 8, 16);
        ctx.fillStyle = state.fg;
        ctx.fillText(text, pp.sx + 12, pp.sy - 6);
      }
    }

    function drawHud(view) {
      if (!state.bounds) return;
      ctx.font = '11px monospace';
      ctx.fillStyle = state.fg;
      const lines = [
        `X: ${state.bounds.xMin.toFixed(3)} → ${state.bounds.xMax.toFixed(3)} m`,
        `Y: ${state.bounds.yMin.toFixed(3)} → ${state.bounds.yMax.toFixed(3)} m`,
        `Z: ${state.bounds.zMin.toFixed(3)} → ${state.bounds.zMax.toFixed(3)} m`,
        `yaw=${(state.yaw * 180 / Math.PI).toFixed(0)}°  pitch=${(state.pitch * 180 / Math.PI).toFixed(0)}°  zoom=${state.zoom.toFixed(2)}×`,
      ];
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], 10, 16 + i * 14);
      }
    }

    function fitCanvas() {
      // Compute available space from parent (avoids feedback loop where the
      // canvas's own intrinsic size grows the page each render tick).
      const parent = canvas.parentElement;
      if (!parent) return { W: 800, H: 500 };
      const parentRect = parent.getBoundingClientRect();
      const toolbar = parent.querySelector('.plot3d-toolbar');
      const toolbarH = toolbar ? toolbar.offsetHeight + 8 : 0;
      const W = Math.max(200, Math.floor(parentRect.width - 4));
      const H = Math.max(200, Math.floor(parentRect.height - toolbarH - 8));
      const dpr = window.devicePixelRatio || 1;
      // Set CSS layout size first (so display is fixed),
      // then set pixel buffer (for sharp rendering at HiDPI).
      if (canvas.style.width !== W + 'px') canvas.style.width = W + 'px';
      if (canvas.style.height !== H + 'px') canvas.style.height = H + 'px';
      const bufW = Math.floor(W * dpr);
      const bufH = Math.floor(H * dpr);
      if (canvas.width !== bufW) canvas.width = bufW;
      if (canvas.height !== bufH) canvas.height = bufH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { W, H };
    }

    function render() {
      const { W, H } = fitCanvas();
      state.bg = getComputedStyle(canvas).backgroundColor;
      state.fg = getComputedStyle(canvas).color;
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, W, H);
      if (!state.bounds) {
        ctx.fillStyle = state.fg;
        ctx.font = '13px sans-serif';
        const zh = !(document.documentElement.lang || '').startsWith('en');
        ctx.fillText(zh ? '尚未產生 3D 軌跡資料,請先執行融合' : 'No 3D trajectory yet — run fusion first', 14, 24);
        return;
      }
      const view = { W, H, yaw: state.yaw, pitch: state.pitch, zoom: state.zoom, bounds: state.bounds };
      drawAxes(view);
      drawTrajectory(view);
      drawHud(view);
    }

    function setView(yaw, pitch) {
      state.yaw = yaw;
      state.pitch = pitch;
      render();
    }

    canvas.addEventListener('mousedown', (e) => {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => { state.dragging = false; });
    canvas.addEventListener('mousemove', (e) => {
      if (state.dragging) {
        const dx = e.clientX - state.lastX;
        const dy = e.clientY - state.lastY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        state.yaw -= dx * 0.01;
        state.pitch += dy * 0.01;
        state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch));
        render();
        return;
      }
      if (!state.bounds || !state.points.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const view = { W: rect.width, H: rect.height, yaw: state.yaw, pitch: state.pitch, zoom: state.zoom, bounds: state.bounds };
      let nearest = -1, nearestDist = 12;
      for (let i = 0; i < state.points.length; i++) {
        const pp = project(state.points[i], view);
        const d = Math.hypot(pp.sx - mx, pp.sy - my);
        if (d < nearestDist) { nearestDist = d; nearest = i; }
      }
      if (nearest !== state.hover) { state.hover = nearest; render(); }
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      state.zoom = Math.max(0.25, Math.min(8, state.zoom * factor));
      render();
    }, { passive: false });

    // Observe the PARENT (not the canvas itself), and debounce, to avoid
    // feedback loops between render → canvas size → ResizeObserver → render.
    let resizeTimer = null;
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 50);
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    function exportPNG(width, height) {
      const off = document.createElement('canvas');
      const W = width || canvas.clientWidth;
      const H = height || canvas.clientHeight;
      off.width = W * 2;
      off.height = H * 2;
      const offCtx = off.getContext('2d');
      offCtx.scale(2, 2);
      const orig = ctx;
      const origFit = canvas.getBoundingClientRect;
      const fakeView = { W, H, yaw: state.yaw, pitch: state.pitch, zoom: state.zoom, bounds: state.bounds };
      offCtx.fillStyle = state.bg;
      offCtx.fillRect(0, 0, W, H);
      drawTo(offCtx, fakeView);
      return off.toDataURL('image/png');
    }

    function drawTo(targetCtx, view) {
      const savedCtx = ctx;
      // Temporarily redirect drawing helpers via closure substitution.
      const localCtx = targetCtx;
      const draw = (fn) => fn(localCtx);

      // Re-implement minimal draw using the local context so we don't depend on outer ctx.
      // Axes
      if (state.showAxes) {
        const { cx, cy, cz, span } = view.bounds;
        const L = span / 2 * 1.15;
        const axes = [
          { from: { X: cx - L, Y: cy, Z: cz }, to: { X: cx + L, Y: cy, Z: cz }, color: '#d04848', label: 'X' },
          { from: { X: cx, Y: cy - L, Z: cz }, to: { X: cx, Y: cy + L, Z: cz }, color: '#48a048', label: 'Y' },
          { from: { X: cx, Y: cy, Z: cz - L }, to: { X: cx, Y: cy, Z: cz + L }, color: '#3878d8', label: 'Z' },
        ];
        localCtx.lineWidth = 1.5;
        localCtx.font = '12px monospace';
        for (const ax of axes) {
          const a = project(ax.from, view);
          const b = project(ax.to, view);
          localCtx.strokeStyle = ax.color;
          localCtx.beginPath();
          localCtx.moveTo(a.sx, a.sy);
          localCtx.lineTo(b.sx, b.sy);
          localCtx.stroke();
          localCtx.fillStyle = ax.color;
          localCtx.fillText(ax.label, b.sx + 4, b.sy + 4);
        }
        localCtx.strokeStyle = 'rgba(140,150,170,0.18)';
        localCtx.lineWidth = 0.6;
        const N = 4;
        for (let i = -N; i <= N; i++) {
          const t = (i / N) * L;
          const a1 = project({ X: cx + t, Y: cy - L, Z: cz }, view);
          const b1 = project({ X: cx + t, Y: cy + L, Z: cz }, view);
          const a2 = project({ X: cx - L, Y: cy + t, Z: cz }, view);
          const b2 = project({ X: cx + L, Y: cy + t, Z: cz }, view);
          localCtx.beginPath(); localCtx.moveTo(a1.sx, a1.sy); localCtx.lineTo(b1.sx, b1.sy); localCtx.stroke();
          localCtx.beginPath(); localCtx.moveTo(a2.sx, a2.sy); localCtx.lineTo(b2.sx, b2.sy); localCtx.stroke();
        }
      }

      const projected = state.points.map(p => ({ ...project(p, view), p }));
      if (state.showLine && projected.length >= 2) {
        localCtx.lineWidth = 1.6;
        for (let i = 1; i < projected.length; i++) {
          const a = projected[i - 1], b = projected[i];
          const t = i / (projected.length - 1);
          localCtx.strokeStyle = `hsl(${220 - t * 180}, 70%, 50%)`;
          localCtx.beginPath();
          localCtx.moveTo(a.sx, a.sy);
          localCtx.lineTo(b.sx, b.sy);
          localCtx.stroke();
        }
      }
      if (state.showPoints) {
        for (let i = 0; i < projected.length; i++) {
          const pp = projected[i];
          const t = i / Math.max(1, projected.length - 1);
          localCtx.fillStyle = `hsl(${220 - t * 180}, 80%, 45%)`;
          localCtx.beginPath();
          localCtx.arc(pp.sx, pp.sy, 2.5, 0, Math.PI * 2);
          localCtx.fill();
        }
      }
    }

    function exportFourViews() {
      if (!state.bounds) return null;
      const cellW = canvas.clientWidth, cellH = canvas.clientHeight;
      const off = document.createElement('canvas');
      off.width = cellW * 2;
      off.height = cellH * 2;
      const offCtx = off.getContext('2d');
      offCtx.fillStyle = state.bg;
      offCtx.fillRect(0, 0, off.width, off.height);

      const views = [
        { yaw: 0, pitch: Math.PI / 2 - 0.05, label: '頂視 Top (XY)', x: 0, y: 0 },
        { yaw: 0, pitch: 0, label: '正視 Front (XZ)', x: cellW, y: 0 },
        { yaw: -Math.PI / 2, pitch: 0, label: '側視 Side (YZ)', x: 0, y: cellH },
        { yaw: -0.6, pitch: 0.5, label: '等角 Iso', x: cellW, y: cellH },
      ];
      for (const v of views) {
        offCtx.save();
        offCtx.translate(v.x, v.y);
        offCtx.beginPath();
        offCtx.rect(0, 0, cellW, cellH);
        offCtx.clip();
        offCtx.strokeStyle = '#888';
        offCtx.lineWidth = 1;
        offCtx.strokeRect(0.5, 0.5, cellW - 1, cellH - 1);
        offCtx.fillStyle = state.fg;
        offCtx.font = '12px sans-serif';
        offCtx.fillText(v.label, 8, 16);
        const view = { W: cellW, H: cellH, yaw: v.yaw, pitch: v.pitch, zoom: state.zoom, bounds: state.bounds };
        drawTo(offCtx, view);
        offCtx.restore();
      }
      return off.toDataURL('image/png');
    }

    return {
      setData,
      render,
      setView,
      setShowPoints: (v) => { state.showPoints = v; render(); },
      setShowLine: (v) => { state.showLine = v; render(); },
      setShowAxes: (v) => { state.showAxes = v; render(); },
      resetView: () => { state.yaw = -0.6; state.pitch = 0.5; state.zoom = 1; render(); },
      exportPNG,
      exportFourViews,
    };
  }

  global.MotionLab3DPlot = { create: createPlot3D };
})(typeof window !== 'undefined' ? window : globalThis);
