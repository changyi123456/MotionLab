// MotionLab 3D — exporters: CSV, Python plot script, .motionlab3d project file.

(function (global) {
  'use strict';

  function fmt(v, digits) {
    if (!Number.isFinite(v)) return '';
    return Number(v).toFixed(digits == null ? 6 : digits);
  }

  function buildCSV(fused, params, quality, meta) {
    const lines = [];
    const m = meta || {};
    lines.push('# MotionLab 3D Workbench — Fused Trajectory');
    lines.push(`# generated: ${new Date().toISOString()}`);
    lines.push(`# camera_A_video: ${m.videoA || ''}`);
    lines.push(`# camera_B_video: ${m.videoB || ''}`);
    lines.push(`# fps_A: ${m.fpsA || ''}`);
    lines.push(`# fps_B: ${m.fpsB || ''}`);
    lines.push(`# sync_frame_A: ${m.syncA || ''}`);
    lines.push(`# sync_frame_B: ${m.syncB || ''}`);
    lines.push(`# alpha_parallax_A: ${params.alpha.toExponential(6)}`);
    lines.push(`# beta_parallax_B:  ${params.beta.toExponential(6)}`);
    lines.push(`# z_align_scale:    ${params.scale}`);
    lines.push(`# z_align_offset_m: ${params.offset}`);
    lines.push(`# common_frames: ${quality.commonFrames}`);
    lines.push(`# z_residual_rms_m: ${quality.residRMS}`);
    lines.push(`# x_range_m: ${quality.xRange}`);
    lines.push(`# y_range_m: ${quality.yRange}`);
    lines.push(`# fit_alpha: ${quality.fitAlpha}`);
    lines.push(`# fit_beta: ${quality.fitBeta}`);
    lines.push(`# fit_model: ${quality.fitModel || ''}`);
    lines.push(`# approx_2d_plane_mode: ${!!quality.planeMode}`);
    if (Number.isFinite(quality.xyCorrelation)) lines.push(`# xy_correlation: ${quality.xyCorrelation}`);
    lines.push(`# converged: ${quality.converged} (iterations: ${quality.iterations})`);
    lines.push('# units: t in seconds, all positions in metres.');
    lines.push('# yB_raw is camera B horizontal measurement after +X-side sign correction; yB_aligned also applies B-to-A scale.');
    lines.push('# X and Y are solved per frame with coupled perspective correction before 3D fusion.');
    lines.push('# Z is the fused average of camera A and B Z reconstructions after parallax correction.');
    lines.push('t,X,Y,Z,vx,vy,vz,speed,ax,ay,az,accel,zA_raw,zB_raw,zA_corr,zB_corr,z_resid,xA_raw,yB_raw,yB_aligned');
    for (const p of fused) {
      lines.push([
        fmt(p.t, 6),
        fmt(p.X), fmt(p.Y), fmt(p.Z),
        fmt(p.vx), fmt(p.vy), fmt(p.vz), fmt(p.speed),
        fmt(p.ax), fmt(p.ay), fmt(p.az), fmt(p.accel),
        fmt(p.zA_raw), fmt(p.zB_raw), fmt(p.zA_corr), fmt(p.zB_corr), fmt(p.z_resid),
        fmt(p.xA_raw), fmt(p.yB_raw), fmt(p.yB_aligned),
      ].join(','));
    }
    return lines.join('\n') + '\n';
  }

  function buildPythonScript(csvBaseName) {
    const csvName = csvBaseName + '.csv';
    return `"""
MotionLab 3D — 3D trajectory plot helper

執行方式:
    pip install pandas matplotlib numpy
    python ${csvBaseName}_plot.py

如要疊加理論軌跡,自行準備一份 theory.csv,欄位至少包含 t, X, Y, Z(秒、公尺),
然後把下方 THEORY_CSV 變數改成你的檔名,並取消註解相關段落。

詳細說明請看附帶的 docs/PYTHON_SCRIPT_USAGE.md。
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d import Axes3D  # noqa: F401  (registers the 3d projection)

HERE = Path(__file__).resolve().parent
MEAS_CSV = HERE / "${csvName}"
THEORY_CSV = HERE / "theory.csv"   # 自己準備這個檔案,不存在會自動跳過

def load_csv(path: Path):
    if not path.exists():
        return None
    return pd.read_csv(path, comment="#")

def main() -> int:
    if not MEAS_CSV.exists():
        print(f"找不到量測資料 CSV: {MEAS_CSV}", file=sys.stderr)
        return 1

    meas = load_csv(MEAS_CSV)
    if meas is None or meas.empty:
        print("量測 CSV 為空", file=sys.stderr)
        return 1

    theory = load_csv(THEORY_CSV)

    fig = plt.figure(figsize=(11, 8))
    ax = fig.add_subplot(111, projection="3d")

    ax.plot(meas["X"], meas["Y"], meas["Z"], color="#1f6fdc", lw=1.6, label="Measured")
    ax.scatter(meas["X"], meas["Y"], meas["Z"], c=meas["t"], cmap="viridis", s=10, label="_nolegend_")

    if theory is not None and not theory.empty:
        ax.plot(theory["X"], theory["Y"], theory["Z"],
                color="#c4392f", lw=1.4, ls="--", label="Theory")

        def interp(col):
            return np.interp(meas["t"], theory["t"], theory[col])

        try:
            tx = interp("X"); ty = interp("Y"); tz = interp("Z")
            dx = meas["X"] - tx; dy = meas["Y"] - ty; dz = meas["Z"] - tz
            dist = np.sqrt(dx**2 + dy**2 + dz**2)
            print(f"Theory comparison: RMS distance error = {np.sqrt((dist**2).mean()):.4f} m")
            print(f"                   max distance error = {dist.max():.4f} m")
        except Exception as exc:
            print(f"理論比較計算失敗: {exc}", file=sys.stderr)

    ax.set_xlabel("X (m)")
    ax.set_ylabel("Y (m)")
    ax.set_zlabel("Z (m)")
    ax.set_title("MotionLab 3D Trajectory")
    ax.legend()

    try:
        ax.set_box_aspect((np.ptp(meas["X"]) or 1,
                           np.ptp(meas["Y"]) or 1,
                           np.ptp(meas["Z"]) or 1))
    except Exception:
        pass

    out_png = HERE / "${csvBaseName}_plot.png"
    plt.tight_layout()
    plt.savefig(out_png, dpi=150)
    print(f"已輸出: {out_png}")
    plt.show()
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
`;
  }

  function buildProjectJSON(viewA, viewB, fusionResult, meta) {
    const compact = (track) => track.map(p => ({ frame: p.frame, px: p.px, py: p.py }));
    return JSON.stringify({
      app: 'motionlab-3d-workbench',
      version: '0.3.1',
      saved_at: new Date().toISOString(),
      videoA: { name: viewA.name || '', path: viewA.path || '', fps: viewA.fps, frameCount: viewA.frameCount },
      videoB: { name: viewB.name || '', path: viewB.path || '', fps: viewB.fps, frameCount: viewB.frameCount },
      calibrationA: viewA.calibration,
      calibrationB: viewB.calibration,
      syncFrameA: viewA.syncFrame,
      syncFrameB: viewB.syncFrame,
      trackA: compact(viewA.track || []),
      trackB: compact(viewB.track || []),
      fusion: fusionResult ? {
        params: fusionResult.params,
        quality: fusionResult.quality,
      } : null,
      meta: meta || {},
    }, null, 2);
  }

  function loadProjectJSON(text) {
    const data = JSON.parse(text);
    if (data.app !== 'motionlab-3d-workbench') {
      throw new Error('不是 MotionLab 3D 專案檔');
    }
    return data;
  }

  global.MotionLab3DExport = {
    buildCSV,
    buildPythonScript,
    buildProjectJSON,
    loadProjectJSON,
  };
})(typeof window !== 'undefined' ? window : globalThis);
