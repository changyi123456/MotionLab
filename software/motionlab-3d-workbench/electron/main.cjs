const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme } = require("electron");
const { pathToFileURL } = require("url");
const childProcess = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const nativeVideoExts = new Set([".mp4", ".m4v", ".mov", ".webm", ".ogg", ".ogv"]);
const transcodeVideoExts = new Set([".avi", ".wmv", ".mkv", ".mpg", ".mpeg", ".ts", ".mts", ".m2ts", ".flv"]);
const supportedVideoExts = new Set([...nativeVideoExts, ...transcodeVideoExts]);
const fallbackAnalysisFps = 30;
const APP_VERSION = "0.3.1";

let mainWindow = null;
const activeJobs = new Map();

function appRoot() {
  return app.isPackaged ? process.resourcesPath : app.getAppPath();
}

function userDataFile(name) {
  return path.join(app.getPath("userData"), name);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

function loadWindowState() {
  const defaults = { width: 1600, height: 1000, x: undefined, y: undefined, maximized: false };
  return { ...defaults, ...readJsonSafe(userDataFile("window-state.json"), {}) };
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  const isMax = win.isMaximized();
  const bounds = isMax ? (win.getNormalBounds?.() || win.getBounds()) : win.getBounds();
  writeJsonSafe(userDataFile("window-state.json"), { ...bounds, maximized: isMax });
}

function loadPrefs() {
  return readJsonSafe(userDataFile("prefs.json"), { theme: "light" });
}

function savePrefs(patch) {
  const next = { ...loadPrefs(), ...patch };
  writeJsonSafe(userDataFile("prefs.json"), next);
  return next;
}

const ffmpegName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";

function candidateFfmpegPaths() {
  const root = appRoot();
  const exeDir = path.dirname(process.execPath);
  return [
    process.env.FFMPEG_PATH,
    path.join(root, "ffmpeg", "bin", ffmpegName),
    path.join(root, ffmpegName),
    path.join(exeDir, ffmpegName),
    path.join(exeDir, "ffmpeg", "bin", ffmpegName),
  ].filter(Boolean);
}

function executableFile(candidate) {
  try {
    if (!fs.statSync(candidate).isFile()) return false;
    fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findFfmpeg() {
  for (const candidate of candidateFfmpegPaths()) {
    if (executableFile(candidate)) return candidate;
  }
  const pathDirs = String(process.env.PATH || "").split(path.delimiter);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, ffmpegName);
    if (executableFile(candidate)) return candidate;
  }
  return null;
}

function frameSequenceDir(inputPath, slot) {
  const tempRoot = path.join(os.tmpdir(), "motionlab-3d");
  fs.mkdirSync(tempRoot, { recursive: true });
  const stem = path.basename(inputPath, path.extname(inputPath)).replace(/[^\w.-]+/g, "-") || "video";
  return path.join(tempRoot, `${slot}-${stem}-${Date.now()}-frames`);
}

function parseFps(text) {
  for (const pattern of [/,\s*([0-9]+(?:\.[0-9]+)?)\s*fps(?:,|\s)/i, /,\s*([0-9]+(?:\.[0-9]+)?)\s*tbr(?:,|\s)/i]) {
    const match = text.match(pattern);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value) && value >= 1 && value <= 240) return value;
  }
  return fallbackAnalysisFps;
}

function parseDurationSec(text) {
  const match = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function probeVideoMeta(ffmpegPath, inputPath) {
  return new Promise((resolve) => {
    const child = childProcess.spawn(ffmpegPath, ["-hide_banner", "-i", inputPath], { windowsHide: true });
    let output = "";
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    child.on("error", () => resolve({ fps: fallbackAnalysisFps, durationSec: 0 }));
    child.on("close", () => resolve({ fps: parseFps(output), durationSec: parseDurationSec(output) }));
  });
}

function emitProgress(slot, percent, message) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("video:progress", { slot, percent, message });
}

function extractFrames(slot, ffmpegPath, inputPath, outputDir, totalFrames) {
  fs.mkdirSync(outputDir, { recursive: true });
  const pattern = path.join(outputDir, "frame-%06d.jpg");
  const args = [
    "-y", "-hide_banner", "-loglevel", "info", "-stats",
    "-fflags", "+genpts",
    "-i", inputPath,
    "-map", "0:v:0",
    "-vsync", "0",
    "-q:v", "2",
    pattern,
  ];
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(ffmpegPath, args, { windowsHide: true });
    activeJobs.set(slot, child);
    let stderr = "";
    let lastPercent = 0;
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      const frameMatch = text.match(/frame=\s*(\d+)/);
      if (frameMatch && totalFrames > 0) {
        const done = Number(frameMatch[1]);
        const pct = Math.min(99, Math.floor((done / totalFrames) * 100));
        if (pct !== lastPercent) {
          lastPercent = pct;
          emitProgress(slot, pct, `${done} / ${totalFrames}`);
        }
      }
    });
    child.on("error", (err) => { activeJobs.delete(slot); reject(err); });
    child.on("close", (code, signal) => {
      activeJobs.delete(slot);
      if (signal === "SIGTERM" || signal === "SIGKILL") { reject(new Error("Cancelled")); return; }
      if (code !== 0) {
        reject(new Error(stderr.trim().split("\n").slice(-3).join("\n") || `FFmpeg exited with code ${code}`));
        return;
      }
      const frames = fs.readdirSync(outputDir)
        .filter((name) => /^frame-\d+\.jpg$/i.test(name))
        .sort()
        .map((name) => path.join(outputDir, name));
      if (!frames.length) reject(new Error("FFmpeg did not extract any frames."));
      else resolve(frames);
    });
  });
}

async function processVideoPath(slot, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!supportedVideoExts.has(ext)) {
    return { ok: false, name: path.basename(filePath), message: `Unsupported file extension: ${ext}` };
  }
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    return { ok: false, name: path.basename(filePath), message: "FFmpeg not found. Reinstall the app or set FFMPEG_PATH." };
  }
  const outputDir = frameSequenceDir(filePath, slot);
  emitProgress(slot, 0, "probe");
  const meta = await probeVideoMeta(ffmpeg, filePath);
  const total = Math.max(1, Math.round((meta.durationSec || 0) * (meta.fps || fallbackAnalysisFps)));
  try {
    const frames = await extractFrames(slot, ffmpeg, filePath, outputDir, total);
    emitProgress(slot, 100, "done");
    return {
      ok: true,
      slot,
      fps: meta.fps,
      originalPath: filePath,
      frameCount: frames.length,
      frames: frames.map((p) => pathToFileURL(p).toString()),
      framesAbs: frames,
      outputDir,
      name: path.basename(filePath),
    };
  } catch (error) {
    emitProgress(slot, 0, "");
    return { ok: false, name: path.basename(filePath), message: error.message };
  }
}

async function chooseVideoFile(slot) {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: slot === "A" ? "Open XZ-View Video (Camera A)" : "Open YZ-View Video (Camera B)",
    properties: ["openFile"],
    filters: [
      { name: "Video Files", extensions: ["mp4", "m4v", "mov", "webm", "ogg", "ogv", "avi", "wmv", "mkv", "mpg", "mpeg", "ts", "mts", "m2ts", "flv"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  return processVideoPath(slot, result.filePaths[0]);
}

async function saveProjectDialog(args) {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save MotionLab 3D Project",
    defaultPath: args?.defaultName || "project.motionlab3d",
    filters: [{ name: "MotionLab 3D Project", extensions: ["motionlab3d"] }, { name: "All Files", extensions: ["*"] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  try {
    fs.writeFileSync(result.filePath, args?.content ?? "", "utf-8");
    return { ok: true, path: result.filePath };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

async function openProjectDialog() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open MotionLab 3D Project",
    properties: ["openFile"],
    filters: [{ name: "MotionLab 3D Project", extensions: ["motionlab3d", "json"] }, { name: "All Files", extensions: ["*"] }],
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  try {
    const text = fs.readFileSync(result.filePaths[0], "utf-8");
    return { ok: true, path: result.filePaths[0], text };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

async function exportBundleDialog(args) {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Export 3D Trajectory Bundle",
    defaultPath: args?.defaultName || "trajectory_3d",
    filters: [{ name: "Base name (no extension)", extensions: ["*"] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const stem = result.filePath.replace(/\.[^./\\]+$/, "");
  const written = [];
  try {
    if (args?.csv != null) {
      const p = `${stem}.csv`;
      fs.writeFileSync(p, args.csv, "utf-8");
      written.push(p);
    }
    if (args?.python != null) {
      const p = `${stem}_plot.py`;
      fs.writeFileSync(p, args.python, "utf-8");
      written.push(p);
    }
    if (args?.png != null) {
      const p = `${stem}_3d.png`;
      fs.writeFileSync(p, Buffer.from(args.png, "base64"));
      written.push(p);
    }
    if (args?.png4 != null) {
      const p = `${stem}_3d_4views.png`;
      fs.writeFileSync(p, Buffer.from(args.png4, "base64"));
      written.push(p);
    }
    if (args?.project != null) {
      const p = `${stem}.motionlab3d`;
      fs.writeFileSync(p, args.project, "utf-8");
      written.push(p);
    }
    return { ok: true, files: written };
  } catch (error) {
    return { ok: false, message: error.message, files: written };
  }
}

function encodeFramesToVideo(ffmpegPath, framesDir, outputPath, fps, slot) {
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-stats",
    "-framerate", String(fps),
    "-i", path.join(framesDir, "frame-%06d.jpg"),
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-preset", "veryfast",
    "-crf", "20",
    outputPath,
  ];
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(ffmpegPath, args, { windowsHide: true });
    activeJobs.set(slot, child);
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", (err) => { activeJobs.delete(slot); reject(err); });
    child.on("close", (code) => {
      activeJobs.delete(slot);
      if (code !== 0) reject(new Error(stderr.trim().split("\n").slice(-3).join("\n") || `ffmpeg exit ${code}`));
      else resolve(outputPath);
    });
  });
}

async function saveDemoBundle(args) {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) return { ok: false, message: "FFmpeg not found, cannot encode demo videos" };

  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save Demo Bundle",
    defaultPath: args?.defaultName || `demo_${args?.sceneId || "scene"}`,
    filters: [{ name: "Base name (no extension)", extensions: ["*"] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const stem = result.filePath.replace(/\.[^./\\]+$/, "");

  const tempRoot = path.join(os.tmpdir(), "motionlab-3d-demo");
  fs.mkdirSync(tempRoot, { recursive: true });
  const dirA = path.join(tempRoot, `A-${Date.now()}`);
  const dirB = path.join(tempRoot, `B-${Date.now() + 1}`);
  fs.mkdirSync(dirA, { recursive: true });
  fs.mkdirSync(dirB, { recursive: true });

  function writeFrames(dir, frames) {
    for (let i = 0; i < frames.length; i++) {
      const dataUrl = frames[i];
      const comma = dataUrl.indexOf(",");
      const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
      const fname = `frame-${String(i + 1).padStart(6, "0")}.jpg`;
      fs.writeFileSync(path.join(dir, fname), Buffer.from(b64, "base64"));
      if (mainWindow && !mainWindow.isDestroyed() && (i % 10 === 0 || i === frames.length - 1)) {
        mainWindow.webContents.send("demo:progress", {
          stage: "writeFrames",
          slot: dir === dirA ? "A" : "B",
          current: i + 1,
          total: frames.length,
        });
      }
    }
  }

  const written = [];
  try {
    if (mainWindow) mainWindow.webContents.send("demo:progress", { stage: "writeFrames", current: 0, total: 1 });
    writeFrames(dirA, args.framesA || []);
    writeFrames(dirB, args.framesB || []);

    if (mainWindow) mainWindow.webContents.send("demo:progress", { stage: "encode", slot: "A" });
    const outA = `${stem}_camera_A.mp4`;
    await encodeFramesToVideo(ffmpeg, dirA, outA, args.fps || 60, "demoA");
    written.push(outA);

    if (mainWindow) mainWindow.webContents.send("demo:progress", { stage: "encode", slot: "B" });
    const outB = `${stem}_camera_B.mp4`;
    await encodeFramesToVideo(ffmpeg, dirB, outB, args.fps || 60, "demoB");
    written.push(outB);

    if (args.truthCSV) {
      const truthPath = `${stem}_truth.csv`;
      fs.writeFileSync(truthPath, args.truthCSV, "utf-8");
      written.push(truthPath);
    }

    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });

    if (mainWindow) mainWindow.webContents.send("demo:progress", { stage: "done" });
    return { ok: true, files: written };
  } catch (error) {
    if (mainWindow) mainWindow.webContents.send("demo:progress", { stage: "error" });
    return { ok: false, message: error.message, files: written };
  }
}

function cancelJob(slot) {
  const job = activeJobs.get(slot);
  if (job) {
    try { job.kill("SIGTERM"); } catch {}
    activeJobs.delete(slot);
    emitProgress(slot, 0, "");
    return { ok: true };
  }
  return { ok: false };
}

function buildMenu() {
  const send = (channel, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  };
  const template = [
    {
      label: "&File",
      submenu: [
        { label: "Open Camera A (XZ view)…", accelerator: "CmdOrCtrl+1", click: () => send("menu:open-video", "A") },
        { label: "Open Camera B (YZ view)…", accelerator: "CmdOrCtrl+2", click: () => send("menu:open-video", "B") },
        { type: "separator" },
        { label: "Open Project…", accelerator: "CmdOrCtrl+O", click: () => send("menu:open-project") },
        { label: "Save Project", accelerator: "CmdOrCtrl+S", click: () => send("menu:save") },
        { label: "Export Bundle…", accelerator: "CmdOrCtrl+E", click: () => send("menu:export") },
        { type: "separator" },
        process.platform === "darwin" ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "&Edit",
      submenu: [
        { label: "Undo", accelerator: "CmdOrCtrl+Z", click: () => send("menu:undo") },
        { label: "Redo", accelerator: "CmdOrCtrl+Y", click: () => send("menu:redo") },
        ...(process.platform === "darwin" ? [{ role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] : []),
      ],
    },
    {
      label: "&View",
      submenu: [
        { label: "Toggle Theme", accelerator: "CmdOrCtrl+T", click: () => send("menu:toggle-theme") },
        { type: "separator" },
        { label: "Zoom In", accelerator: "CmdOrCtrl+=", click: () => send("menu:zoom-in") },
        { label: "Zoom Out", accelerator: "CmdOrCtrl+-", click: () => send("menu:zoom-out") },
        { label: "Reset Zoom", accelerator: "CmdOrCtrl+0", click: () => send("menu:zoom-reset") },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "reload" },
        { role: "toggleDevTools" },
      ],
    },
    {
      label: "&Fusion",
      submenu: [
        { label: "Run 3D Fusion", accelerator: "F5", click: () => send("menu:run-fusion") },
        { label: "Show 3D Plot", accelerator: "F6", click: () => send("menu:show-3d") },
        { type: "separator" },
        { label: "Generate Demo Videos…", accelerator: "F4", click: () => send("menu:open-demo") },
      ],
    },
    {
      label: "&Help",
      submenu: [
        { label: "Keyboard Shortcuts", accelerator: "F1", click: () => send("menu:show-help") },
        { type: "separator" },
        { label: "Z-Axis Fusion Principle", click: () => send("menu:show-doc", "Z_AXIS_FUSION") },
        { label: "Python Script Usage", click: () => send("menu:show-doc", "PYTHON_SCRIPT_USAGE") },
        { type: "separator" },
        { label: `About MotionLab 3D ${APP_VERSION}`, click: () => {
          dialog.showMessageBox(mainWindow, {
            type: "info",
            title: "About",
            message: `MotionLab 3D Workbench ${APP_VERSION}`,
            detail: `Electron ${process.versions.electron}\nFFmpeg: ${findFfmpeg() || "not found"}`,
          });
        } },
      ],
    },
  ];
  if (process.platform === "darwin") {
    template.unshift({ role: "appMenu" });
    template.push({ role: "windowMenu" });
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function readDocFile(name) {
  try {
    const p = path.join(appRoot(), "docs", `${name}.md`);
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf-8");
    const p2 = path.join(app.getAppPath(), "docs", `${name}.md`);
    if (fs.existsSync(p2)) return fs.readFileSync(p2, "utf-8");
  } catch {}
  return "";
}

function appIconPath() {
  const candidates = [
    path.join(appRoot(), "assets", "aiphysics-teacher-logo.png"),
    path.join(app.getAppPath(), "assets", "aiphysics-teacher-logo.png"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function createWindow() {
  const winState = loadWindowState();
  const prefs = loadPrefs();
  nativeTheme.themeSource = prefs.theme === "dark" ? "dark" : "light";

  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 1280,
    minHeight: 800,
    backgroundColor: prefs.theme === "dark" ? "#0f1620" : "#eef2f6",
    title: "MotionLab 3D Workbench",
    icon: appIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (winState.maximized) mainWindow.maximize();

  mainWindow.once("ready-to-show", () => mainWindow.show());

  buildMenu();

  let saveStateTimer = null;
  const persistState = () => {
    clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(() => saveWindowState(mainWindow), 300);
  };
  mainWindow.on("resize", persistState);
  mainWindow.on("move", persistState);
  mainWindow.on("maximize", persistState);
  mainWindow.on("unmaximize", persistState);
  mainWindow.on("close", () => saveWindowState(mainWindow));
  mainWindow.on("closed", () => { mainWindow = null; });

  mainWindow.loadFile(path.join(app.getAppPath(), "index.html"));
}

app.whenReady().then(() => {
  ipcMain.handle("video:open", (_e, slot) => chooseVideoFile(slot));
  ipcMain.handle("video:cancel", (_e, slot) => cancelJob(slot));
  ipcMain.handle("project:save", (_e, args) => saveProjectDialog(args));
  ipcMain.handle("project:save-to", (_e, args) => {
    try { fs.writeFileSync(args.path, args.content ?? "", "utf-8"); return { ok: true, path: args.path }; }
    catch (e) { return { ok: false, message: e.message }; }
  });
  ipcMain.handle("project:open", openProjectDialog);
  ipcMain.handle("export:bundle", (_e, args) => exportBundleDialog(args));
  ipcMain.handle("demo:save", (_e, args) => saveDemoBundle(args));
  ipcMain.handle("prefs:get", () => loadPrefs());
  ipcMain.handle("prefs:set", (_e, patch) => savePrefs(patch));
  ipcMain.handle("doc:read", (_e, name) => readDocFile(name));
  ipcMain.handle("runtime:info", () => ({
    appVersion: APP_VERSION,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    ffmpegPath: findFfmpeg(),
  }));
  ipcMain.on("theme:set", (_e, theme) => {
    nativeTheme.themeSource = theme === "dark" ? "dark" : "light";
    savePrefs({ theme });
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
