// MotionLab 3D — synthetic 3D scene generator + dual-view renderer.
//
// Renders a known 3D trajectory from two orthogonal cameras and produces:
//   - frame sequence for camera A (XZ view, looking along +Y)
//   - frame sequence for camera B (YZ view, camera on +X looking toward -X)
//   - ground-truth CSV (X, Y, Z over time) for direct comparison with fusion result
//
// Camera distance controls perspective (parallax) strength:
//   large distance  → near orthographic (alpha, beta → 0)
//   small distance  → strong parallax    (alpha, beta sizable, tests self-calibration)

(function (global) {
  'use strict';

  const scenes = {
    projectile_basic: {
      name: '斜拋(直線退化)',
      nameEn: 'Projectile (degenerate line)',
      desc: 'X 與 Y 嚴格成比例 → 視差校正會退化(用來示範 §6.1 的限制)',
      descEn: 'X and Y strictly proportional → parallax fit degenerates (demonstrates the §6.1 limitation)',
      duration: 1.0,
      g: 9.8,
      bounds: { xLim: [-0.3, 2.0], yLim: [-0.3, 1.2], zLim: [-3.5, 2.0] },
      trajectory(t) {
        const v0x = 1.5, v0y = 0.8, z0 = 1.5;
        return { X: v0x * t, Y: v0y * t, Z: z0 - 0.5 * 9.8 * t * t };
      },
    },
    projectile_spin: {
      name: '斜拋帶側旋(Magnus)',
      nameEn: 'Projectile with sidespin (Magnus)',
      desc: '彎曲軌跡 → 破解直線退化,自校正應該漂亮收斂',
      descEn: 'Curved path → breaks the line degeneracy; self-calibration should converge cleanly',
      duration: 1.2,
      bounds: { xLim: [-0.3, 2.5], yLim: [-0.3, 1.5], zLim: [-4.5, 2.5] },
      trajectory(t) {
        const v0x = 1.5, v0y = 0.8, z0 = 1.8;
        return {
          X: v0x * t + 0.25 * Math.sin(2.5 * t),
          Y: v0y * t,
          Z: z0 - 0.5 * 9.8 * t * t,
        };
      },
    },
    pendulum_3d: {
      name: '3D 圓錐擺',
      nameEn: '3D conical pendulum',
      desc: 'X、Y 同相位差圓周擺動,Z 受耦合略有微擾',
      descEn: 'Circular X/Y motion with a small coupled Z perturbation',
      duration: 4.0,
      bounds: { xLim: [-0.8, 0.8], yLim: [-0.8, 0.8], zLim: [-0.55, 0.05] },
      trajectory(t) {
        const r = 0.6, omega = 2 * Math.PI * 0.5;
        return {
          X: r * Math.cos(omega * t),
          Y: r * Math.sin(omega * t),
          Z: -0.30 + 0.04 * Math.cos(2 * omega * t),
        };
      },
    },
    helix_drop: {
      name: '螺旋下降',
      nameEn: 'Helical descent',
      desc: '圓周運動 + 等速下降,三軸都有變化(自校正最佳測試)',
      descEn: 'Circular motion + constant descent; all three axes vary (best self-calibration test)',
      duration: 3.0,
      bounds: { xLim: [-0.7, 0.7], yLim: [-0.7, 0.7], zLim: [0, 1.7] },
      trajectory(t) {
        const r = 0.5, omega = 2 * Math.PI * 1.0;
        return {
          X: r * Math.cos(omega * t),
          Y: r * Math.sin(omega * t),
          Z: 1.5 - 0.4 * t,
        };
      },
    },
    spring_lateral: {
      name: '彈簧 + 側向擺',
      nameEn: 'Spring + lateral sway',
      desc: '垂直彈簧振盪 + X 方向小擺,Y 方向慢漂移',
      descEn: 'Vertical spring oscillation + small X sway and slow Y drift',
      duration: 4.0,
      bounds: { xLim: [-0.4, 0.4], yLim: [-0.3, 0.3], zLim: [0.3, 1.7] },
      trajectory(t) {
        return {
          X: 0.3 * Math.sin(2 * Math.PI * 0.4 * t),
          Y: 0.15 * Math.sin(2 * Math.PI * 0.25 * t + 1.0),
          Z: 1.0 + 0.4 * Math.sin(2 * Math.PI * 1.2 * t),
        };
      },
    },
  };

  function listScenes() {
    return Object.keys(scenes).map(id => ({
      id,
      name: scenes[id].name, desc: scenes[id].desc,
      nameEn: scenes[id].nameEn || scenes[id].name,
      descEn: scenes[id].descEn || scenes[id].desc,
    }));
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Project 3D point through perspective camera.
  // cameraType: 'A' looks from +Y toward -Y (sees XZ); 'B' looks from +X toward -X (sees YZ).
  // In the MotionLab lab convention, B's image +horizontal is world -Y.
  // sceneCenter: the look-at point (we centre the camera on the data centroid).
  // dist: camera distance from scene centre, in metres.
  function projectCamera(p, cameraType, dist, sceneCenter) {
    if (cameraType === 'A') {
      const horiz = p.X - sceneCenter.X;
      const vert = p.Z - sceneCenter.Z;
      const depth = dist - (p.Y - sceneCenter.Y);
      if (depth <= 0.05) return null;
      const f = dist;
      return { h: horiz * f / depth, v: vert * f / depth, d: depth };
    } else {
      const horiz = sceneCenter.Y - p.Y;
      const vert = p.Z - sceneCenter.Z;
      const depth = dist - (p.X - sceneCenter.X);
      if (depth <= 0.05) return null;
      const f = dist;
      return { h: horiz * f / depth, v: vert * f / depth, d: depth };
    }
  }

  // Convert projected metres → image pixels.
  function projToPx(proj, width, height, mPerScreen) {
    const cx = width / 2, cy = height / 2;
    const pxPerMeter = Math.min(width, height) / mPerScreen;
    return { x: cx + proj.h * pxPerMeter, y: cy - proj.v * pxPerMeter };
  }

  function computeCenter(scene) {
    const c = {
      X: 0.5 * (scene.bounds.xLim[0] + scene.bounds.xLim[1]),
      Y: 0.5 * (scene.bounds.yLim[0] + scene.bounds.yLim[1]),
      Z: 0.5 * (scene.bounds.zLim[0] + scene.bounds.zLim[1]),
    };
    return c;
  }

  function computeSpan(scene) {
    return Math.max(
      scene.bounds.xLim[1] - scene.bounds.xLim[0],
      scene.bounds.yLim[1] - scene.bounds.yLim[0],
      scene.bounds.zLim[1] - scene.bounds.zLim[0],
    );
  }

  function gaussian() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function renderFrame(ctx, scene, point, frameIdx, totalFrames, cameraType, opts) {
    const { width, height, distance, mPerScreen, ballRadius, noise, syncFrame } = opts;
    const center = computeCenter(scene);

    // background gradient (sky → ground)
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1f2a3c');
    grad.addColorStop(0.55, '#2d3d54');
    grad.addColorStop(0.55, '#3a2a1e');
    grad.addColorStop(1, '#1d130a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // grid floor at Z = zLim[0]
    const z0 = scene.bounds.zLim[0];
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    const N = 8;
    for (let i = -N; i <= N; i++) {
      const t = i / N;
      const a = projectCamera({ X: center.X + t * 1.2, Y: center.Y - 1.2, Z: z0 }, cameraType, distance, center);
      const b = projectCamera({ X: center.X + t * 1.2, Y: center.Y + 1.2, Z: z0 }, cameraType, distance, center);
      if (a && b) {
        const pa = projToPx(a, width, height, mPerScreen);
        const pb = projToPx(b, width, height, mPerScreen);
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      }
      const c = projectCamera({ X: center.X - 1.2, Y: center.Y + t * 1.2, Z: z0 }, cameraType, distance, center);
      const d = projectCamera({ X: center.X + 1.2, Y: center.Y + t * 1.2, Z: z0 }, cameraType, distance, center);
      if (c && d) {
        const pc = projToPx(c, width, height, mPerScreen);
        const pd = projToPx(d, width, height, mPerScreen);
        ctx.beginPath(); ctx.moveTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y); ctx.stroke();
      }
    }

    // calibration ruler (1 m vertical bar at scene corner) — gives user real-world reference for scale calibration
    drawRuler(ctx, scene, cameraType, distance, mPerScreen, width, height);

    // origin marker (yellow cross at world origin)
    const origin = projectCamera({ X: 0, Y: 0, Z: 0 }, cameraType, distance, center);
    if (origin) {
      const op = projToPx(origin, width, height, mPerScreen);
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(op.x - 8, op.y); ctx.lineTo(op.x + 8, op.y);
      ctx.moveTo(op.x, op.y - 8); ctx.lineTo(op.x, op.y + 8); ctx.stroke();
      ctx.fillStyle = '#ffd34d';
      ctx.font = '11px monospace';
      ctx.fillText('O', op.x + 5, op.y - 5);
    }

    // tracked point with noise injection
    const noiseX = noise > 0 ? noise * gaussian() : 0;
    const noiseY = noise > 0 ? noise * gaussian() : 0;

    const pointProj = projectCamera(point, cameraType, distance, center);
    if (pointProj) {
      const pp = projToPx(pointProj, width, height, mPerScreen);
      pp.x += noiseX;
      pp.y += noiseY;
      const apparentRadius = ballRadius * (distance / pointProj.d);
      const radiusPx = apparentRadius * (Math.min(width, height) / mPerScreen);
      const radial = ctx.createRadialGradient(pp.x - radiusPx * 0.3, pp.y - radiusPx * 0.3, radiusPx * 0.1,
                                              pp.x, pp.y, radiusPx);
      radial.addColorStop(0, '#fff5b0');
      radial.addColorStop(0.55, '#ff7a3a');
      radial.addColorStop(1, '#7a1d05');
      ctx.fillStyle = radial;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, Math.max(2, radiusPx), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // sync flash (frame `syncFrame` only)
    if (frameIdx === syncFrame) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SYNC', width / 2, height / 2 + 12);
      ctx.textAlign = 'start';
    }

    // HUD: frame index + camera label
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px monospace';
    ctx.fillText(`CAM ${cameraType}  frame ${String(frameIdx).padStart(4, '0')}/${totalFrames - 1}`, 8, height - 8);
    ctx.fillText(cameraType === 'A' ? 'XZ view (look +Y)' : 'YZ view (from +X; +Y left)', 8, 18);
  }

  function drawRuler(ctx, scene, cameraType, distance, mPerScreen, width, height) {
    const center = computeCenter(scene);
    const xLeft = scene.bounds.xLim[0] + 0.05;
    const yBack = scene.bounds.yLim[0] + 0.05;
    let baseX, baseY;
    if (cameraType === 'A') { baseX = scene.bounds.xLim[1] - 0.1; baseY = center.Y; }
    else                   { baseX = center.X; baseY = scene.bounds.yLim[1] - 0.1; }
    const zBot = scene.bounds.zLim[0];
    const zTop = zBot + 1.0;

    const a = projectCamera({ X: baseX, Y: baseY, Z: zBot }, cameraType, distance, center);
    const b = projectCamera({ X: baseX, Y: baseY, Z: zTop }, cameraType, distance, center);
    if (!a || !b) return;
    const pa = projToPx(a, width, height, mPerScreen);
    const pb = projToPx(b, width, height, mPerScreen);
    ctx.strokeStyle = '#9ed4ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      const z = zBot + f;
      const tick = projectCamera({ X: baseX, Y: baseY, Z: z }, cameraType, distance, center);
      if (!tick) continue;
      const tp = projToPx(tick, width, height, mPerScreen);
      const big = (k % 5) === 0;
      ctx.lineWidth = big ? 2 : 1;
      ctx.strokeStyle = big ? '#ffffff' : '#9ed4ff';
      ctx.beginPath(); ctx.moveTo(tp.x, tp.y); ctx.lineTo(tp.x + (big ? 14 : 8), tp.y); ctx.stroke();
      if (big) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px monospace';
        ctx.fillText(`${z.toFixed(1)}m`, tp.x + 16, tp.y + 3);
      }
    }
  }

  async function generate(opts, onProgress) {
    const sceneId = opts.sceneId || 'helix_drop';
    const scene = scenes[sceneId];
    if (!scene) throw new Error('Unknown scene: ' + sceneId);
    const fps = opts.fps || 60;
    const duration = opts.duration || scene.duration;
    const width = opts.width || 800;
    const height = opts.height || 600;
    const distance = opts.distance || 5.0;
    const ballRadius = opts.ballRadius || 0.04;
    const noise = opts.noise || 0;
    const span = computeSpan(scene);
    const mPerScreen = span * 1.6;
    const totalFrames = Math.max(2, Math.round(duration * fps));
    const syncFrame = Math.min(Math.floor(totalFrames * 0.1), 30);

    const renderOpts = { width, height, distance, mPerScreen, ballRadius, noise, syncFrame };

    const canvasA = document.createElement('canvas');
    const canvasB = document.createElement('canvas');
    canvasA.width = canvasB.width = width;
    canvasA.height = canvasB.height = height;
    const ctxA = canvasA.getContext('2d');
    const ctxB = canvasB.getContext('2d');

    const framesA = new Array(totalFrames);
    const framesB = new Array(totalFrames);
    const truth = new Array(totalFrames);

    for (let i = 0; i < totalFrames; i++) {
      const t = i / fps;
      const point = scene.trajectory(t);
      truth[i] = { t, X: point.X, Y: point.Y, Z: point.Z };
      renderFrame(ctxA, scene, point, i, totalFrames, 'A', renderOpts);
      renderFrame(ctxB, scene, point, i, totalFrames, 'B', renderOpts);
      framesA[i] = canvasA.toDataURL('image/jpeg', 0.85);
      framesB[i] = canvasB.toDataURL('image/jpeg', 0.85);
      if (onProgress && (i % 10 === 0 || i === totalFrames - 1)) {
        onProgress({ frame: i + 1, total: totalFrames });
        await new Promise(r => setTimeout(r, 0));
      }
    }

    return {
      sceneId,
      sceneName: scene.name,
      fps,
      width, height,
      duration,
      framesA, framesB,
      truth,
      syncFrame,
      cameraDistance: distance,
    };
  }

  function buildTruthCSV(truth, fps, syncFrame, sceneId, sceneName, distance) {
    const lines = [];
    lines.push('# MotionLab 3D — Demo Ground Truth');
    lines.push(`# scene_id: ${sceneId}`);
    lines.push(`# scene_name: ${sceneName}`);
    lines.push(`# fps: ${fps}`);
    lines.push(`# sync_frame: ${syncFrame}`);
    lines.push(`# camera_distance_m: ${distance}`);
    lines.push('# t (s), X, Y, Z (m) — true 3D position used to render the demo videos');
    lines.push('# This file is the perfect "theory.csv" for the bundled Python plot script.');
    lines.push('t,X,Y,Z');
    for (const p of truth) {
      lines.push([p.t.toFixed(6), p.X.toFixed(6), p.Y.toFixed(6), p.Z.toFixed(6)].join(','));
    }
    return lines.join('\n') + '\n';
  }

  global.MotionLab3DDemo = { listScenes, scenes, generate, buildTruthCSV };
})(typeof window !== 'undefined' ? window : globalThis);
