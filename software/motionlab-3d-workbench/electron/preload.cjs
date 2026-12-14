const { contextBridge, ipcRenderer } = require("electron");

const menuChannels = [
  "menu:open-video",
  "menu:open-project",
  "menu:save",
  "menu:export",
  "menu:undo",
  "menu:redo",
  "menu:toggle-theme",
  "menu:zoom-in",
  "menu:zoom-out",
  "menu:zoom-reset",
  "menu:run-fusion",
  "menu:show-3d",
  "menu:show-help",
  "menu:show-doc",
  "menu:open-demo",
];

function onDemoProgress(handler) {
  const wrapped = (_event, payload) => handler(payload);
  ipcRenderer.on("demo:progress", wrapped);
  return () => ipcRenderer.removeListener("demo:progress", wrapped);
}

function onMenu(channel, handler) {
  if (!menuChannels.includes(channel)) return () => {};
  const wrapped = (_event, ...args) => {
    if (!document.querySelector("dialog.ml-smart[open]")) handler(...args);
  };
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

function onProgress(handler) {
  const wrapped = (_event, payload) => handler(payload);
  ipcRenderer.on("video:progress", wrapped);
  return () => ipcRenderer.removeListener("video:progress", wrapped);
}

contextBridge.exposeInMainWorld("motionLab3D", {
  isElectron: true,
  openVideo: (slot) => ipcRenderer.invoke("video:open", slot),
  cancelVideo: (slot) => ipcRenderer.invoke("video:cancel", slot),
  saveProject: (args) => ipcRenderer.invoke("project:save", args),
  saveProjectTo: (args) => ipcRenderer.invoke("project:save-to", args),
  openProject: () => ipcRenderer.invoke("project:open"),
  exportBundle: (args) => ipcRenderer.invoke("export:bundle", args),
  saveDemo: (args) => ipcRenderer.invoke("demo:save", args),
  onDemoProgress,
  getPrefs: () => ipcRenderer.invoke("prefs:get"),
  setPrefs: (patch) => ipcRenderer.invoke("prefs:set", patch),
  setTheme: (theme) => ipcRenderer.send("theme:set", theme),
  readDoc: (name) => ipcRenderer.invoke("doc:read", name),
  runtimeInfo: () => ipcRenderer.invoke("runtime:info"),
  onMenu,
  onProgress,
});
