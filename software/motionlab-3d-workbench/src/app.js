// MotionLab 3D Workbench — main application controller.
//
// Holds two independent ViewState objects (one per camera), wires the UI,
// runs fusion, drives the 3D plot, and exports the bundle.

(function () {
  'use strict';

  const desktop = window.motionLab3D || null;
  const Fusion = window.MotionLab3DFusion;
  const Plot3D = window.MotionLab3DPlot;
  const Exporter = window.MotionLab3DExport;
  const Demo = window.MotionLab3DDemo;
  const Centroid = window.MotionLab3DCentroid;

  // ---------- i18n ----------
  const I18N = {
    zh: {
      smartA: '智慧追蹤 A', smartB: '智慧追蹤 B',
      loadCamA: '載入相機 A (XZ 視角)', loadCamB: '載入相機 B (YZ 視角)',
      runFusion: '執行 3D 融合', show3D: '顯示 3D 軌跡',
      genDemo: '產生示範影片', export: '匯出', saveProj: '儲存專案', openProj: '開啟專案',
      planeMode: '近似 2D 平面模式',
      paneATitle: '相機 A — XZ 平面 (橫軸 X, 縱軸 Z)', paneBTitle: '相機 B — YZ 平面 (畫面橫軸 -Y, 輸出世界 Y)',
      notLoaded: '未載入', emptyA: '點擊上方「載入相機 A」開啟拍攝 XZ 平面的影片',
      emptyB: '點擊上方「載入相機 B」開啟拍攝 YZ 平面的影片',
      fps: 'FPS', syncFrame: '同步幀', setSync: '設為當前幀',
      modeOrigin: '設原點', modeScale: '比例尺', modeTrack: '追蹤點', resetTrack: '清除追蹤',
      snapEnabled: '智慧吸附', snapMode: '模式', snapHint: '(Shift 點擊=不吸附)',
      bright: '亮點', dark: '暗點',
      origin: '原點:', scale: '比例:', knownDist: '已知距離', trackCount: '追蹤點:',
      notSet: '未設',
      tabFusion: '融合結果', tabPlot3D: '3D 軌跡圖', tabData: '資料表', tabLog: '日誌',
      tabAuto: '自動追蹤',
      kpiSync: '同步幀差', kpiAlpha: '視差校正 α (相機 A)', kpiBeta: '視差校正 β (相機 B)',
      kpiScale: 'Z 對齊 scale', kpiOffset: 'Z 對齊 offset', kpiResid: 'Z 殘差 RMS', kpiCommon: '共同有效幀數',
      fusionInit: '尚未執行融合。請在兩個視角各自完成原點、比例尺、追蹤點與同步幀設定後,按上方「執行 3D 融合」。',
      plotReset: '重設視角', plotTop: '頂視 (XY)', plotFront: '正視 (XZ)', plotSide: '側視 (YZ)', plotIso: '等角斜視',
      showPoints: '顯示點', showLine: '連線', showAxes: '座標軸',
      dataInfoEmpty: '尚無資料',
      scaleModalTitle: '輸入兩點實際距離', scaleLabel: '距離(公尺)', confirm: '確定', cancel: '取消',
      demoModalTitle: '產生 3D 示範影片',
      demoSceneLabel: '場景', demoFpsLabel: 'FPS', demoDurationLabel: '持續時間 (秒)',
      demoResLabel: '解析度', demoDistLabel: '相機距離 (m)', demoBallLabel: '球體半徑 (m)', demoNoiseLabel: '位置雜訊 (px)',
      demoDistHint: '小=視差強,大=接近正射', demoGenerate: '產生並存檔',
      demoIntro: '產生一段已知的 3D 運動,從兩個正交相機渲染成 MP4,並輸出 ground-truth CSV(可直接當 Python 腳本的 theory.csv)。',
      autoTrackTitle: '自動追蹤(模板比對)',
      autoCapture: '從目前點擷取模板', autoNext: '下一幀', autoRun: '連續執行', autoStop: '停止',
      autoTemplate: '模板大小 (px)', autoSearch: '搜尋半徑 (px)', autoThreshold: '門檻 (0–100)',
      autoEvolve: '模板演化 (0–100)', autoSubpix: '次像素精修',
      autoStatus: '狀態:',  autoNotReady: '未準備',
      layoutSplit: '並排顯示', layoutCamA: '相機 A', layoutCamB: '相機 B',
      layoutHint: '(Tab 鍵快速切換)',
      statusFfmpegDetecting: 'FFmpeg: 偵測中…', statusFusionIdle: '融合: 未執行',
      statusFusionRunPrefix: '融合: 已執行', framesUnit: '幀',
      ffmpegMissing: '✗ 未找到',
      toastFusionDone: '融合完成', toastFusionFail: '融合失敗: ',
      cameraWord: '相機', zoomWord: '縮放',
      planeModeOn: '已啟用近似 2D 平面模式', planeModeOff: '已關閉近似 2D 平面模式',
      docTitle: '文件',
    },
    en: {
      smartA: 'Smart tracking A', smartB: 'Smart tracking B',
      loadCamA: 'Load Camera A (XZ view)', loadCamB: 'Load Camera B (YZ view)',
      runFusion: 'Run 3D fusion', show3D: 'Show 3D plot',
      genDemo: 'Generate demo video', export: 'Export', saveProj: 'Save project', openProj: 'Open project',
      planeMode: 'Approx. 2D plane mode',
      paneATitle: 'Camera A — XZ plane (horizontal X, vertical Z)', paneBTitle: 'Camera B — YZ plane (screen horizontal -Y, output world Y)',
      notLoaded: 'Not loaded', emptyA: 'Click "Load Camera A" above to open an XZ-plane recording',
      emptyB: 'Click "Load Camera B" above to open a YZ-plane recording',
      fps: 'FPS', syncFrame: 'Sync frame', setSync: 'Set to current',
      modeOrigin: 'Origin', modeScale: 'Scale', modeTrack: 'Track', resetTrack: 'Clear track',
      snapEnabled: 'Centroid snap', snapMode: 'Mode', snapHint: '(Shift+click = no snap)',
      bright: 'bright', dark: 'dark',
      origin: 'Origin:', scale: 'Scale:', knownDist: 'Known distance', trackCount: 'Tracked:',
      notSet: 'not set',
      tabFusion: 'Fusion result', tabPlot3D: '3D trajectory', tabData: 'Data table', tabLog: 'Log',
      tabAuto: 'Auto track',
      kpiSync: 'Sync frame diff', kpiAlpha: 'Parallax α (Cam A)', kpiBeta: 'Parallax β (Cam B)',
      kpiScale: 'Z scale', kpiOffset: 'Z offset', kpiResid: 'Z residual RMS', kpiCommon: 'Common frames',
      fusionInit: 'Fusion not yet run. Set origin, scale, sync frame and tracked points in both views, then press "Run 3D fusion" above.',
      plotReset: 'Reset view', plotTop: 'Top (XY)', plotFront: 'Front (XZ)', plotSide: 'Side (YZ)', plotIso: 'Isometric',
      showPoints: 'Points', showLine: 'Line', showAxes: 'Axes',
      dataInfoEmpty: 'No data',
      scaleModalTitle: 'Enter real-world distance for the two clicked points', scaleLabel: 'Distance (m)', confirm: 'OK', cancel: 'Cancel',
      demoModalTitle: 'Generate 3D demo video',
      demoSceneLabel: 'Scene', demoFpsLabel: 'FPS', demoDurationLabel: 'Duration (s)',
      demoResLabel: 'Resolution', demoDistLabel: 'Camera distance (m)', demoBallLabel: 'Ball radius (m)', demoNoiseLabel: 'Position noise (px)',
      demoDistHint: 'small = strong parallax, large = orthographic', demoGenerate: 'Generate and save',
      demoIntro: 'Render a known 3D motion through two orthogonal cameras into MP4, with a ground-truth CSV that the bundled Python script can use as theory.csv.',
      autoTrackTitle: 'Auto Track (template matching)',
      autoCapture: 'Capture template from point', autoNext: 'Next frame', autoRun: 'Run', autoStop: 'Stop',
      autoTemplate: 'Template size (px)', autoSearch: 'Search radius (px)', autoThreshold: 'Threshold (0–100)',
      autoEvolve: 'Template evolve (0–100)', autoSubpix: 'Sub-pixel refine',
      autoStatus: 'Status:', autoNotReady: 'not ready',
      layoutSplit: 'Side by side', layoutCamA: 'Camera A', layoutCamB: 'Camera B',
      layoutHint: '(Tab key cycles)',
      statusFfmpegDetecting: 'FFmpeg: detecting…', statusFusionIdle: 'Fusion: not run',
      statusFusionRunPrefix: 'Fusion: done', framesUnit: 'frames',
      ffmpegMissing: '✗ not found',
      toastFusionDone: 'Fusion complete', toastFusionFail: 'Fusion failed: ',
      cameraWord: 'Camera', zoomWord: 'zoom',
      planeModeOn: 'Approx. 2D plane mode enabled', planeModeOff: 'Approx. 2D plane mode disabled',
      docTitle: 'Document',
    },
  };
  let currentLang = 'zh';
  let approxPlaneMode = false;
  function t(key) {
    return (I18N[currentLang] && I18N[currentLang][key]) || key;
  }
  function updatePlaneModeButton() {
    const btn = document.getElementById('planeModeBtn');
    if (!btn) return;
    btn.classList.toggle('active', approxPlaneMode);
    btn.setAttribute('aria-pressed', approxPlaneMode ? 'true' : 'false');
    btn.title = approxPlaneMode
      ? (currentLang === 'zh' ? '已啟用: 近似平面軌跡會使用保守單參數視差模型' : 'Enabled: uses a conservative single-parameter parallax model')
      : (currentLang === 'zh' ? '適合近似 2D 平面拋體,避免 α/β 退化爆衝' : 'For near-planar projectile paths; avoids degenerate alpha/beta fits');
  }
  function setApproxPlaneMode(enabled) {
    approxPlaneMode = !!enabled;
    updatePlaneModeButton();
  }
  function toggleApproxPlaneMode() {
    setApproxPlaneMode(!approxPlaneMode);
    toast(approxPlaneMode ? t('planeModeOn') : t('planeModeOff'), 'good');
  }
  function applyI18n() {
    const $$ = (id) => document.getElementById(id);
    // Generic data-i18n
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.dataset.i18n;
      if (I18N[currentLang][k]) el.textContent = I18N[currentLang][k];
    });
    // Specific elements
    document.querySelectorAll('.view-pane').forEach((p, i) => {
      const title = p.querySelector('.view-title');
      if (title) title.textContent = i === 0 ? t('paneATitle') : t('paneBTitle');
    });
    if ($$('emptyA')) $$('emptyA').textContent = t('emptyA');
    if ($$('emptyB')) $$('emptyB').textContent = t('emptyB');
    // Snap mode select options
    document.querySelectorAll('select[id^="snapMode"]').forEach(sel => {
      const opts = sel.options;
      if (opts.length >= 3) {
        opts[0].text = 'auto';
        opts[1].text = t('bright');
        opts[2].text = t('dark');
      }
    });
    // Update labels by data-i18n on labels  (handled above)
    // Per-view ctrl-row labels — use class targeting since they're in HTML inline
    document.querySelectorAll('.view-controls .ctrl-row').forEach(row => {
      row.querySelectorAll('label, span').forEach(el => {
        // Replace common Chinese substrings with EN equivalents (best-effort live patching)
        const txt = el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.nodeValue : null;
        if (!txt) return;
        const map = {
          '同步幀 ': t('syncFrame') + ' ',
          '設原點': ' ' + t('modeOrigin'), '比例尺': ' ' + t('modeScale'), '追蹤點': ' ' + t('modeTrack'),
          '智慧吸附': ' ' + t('snapEnabled'), 'ROI ': 'ROI ', '模式 ': t('snapMode') + ' ',
          '原點: ': t('origin') + ' ', '比例: ': t('scale') + ' ', '已知距離 ': t('knownDist') + ' ',
          '追蹤點: ': t('trackCount') + ' ',
          '(Shift 點擊=不吸附)': t('snapHint'),
        };
        for (const k in map) {
          if (txt.includes(k)) {
            el.firstChild.nodeValue = txt.replace(k, map[k]);
            return;
          }
        }
      });
    });
    // Set sync / play / prev / next buttons
    document.querySelectorAll('button[data-act="set-sync"]').forEach(b => b.textContent = t('setSync'));
    document.querySelectorAll('button[data-act="reset-track"]').forEach(b => b.textContent = t('resetTrack'));
    // Bottom tabs
    document.querySelectorAll('.bottom-tabs .tab').forEach(tab => {
      const tabKey = tab.dataset.tab;
      const map = { fusion: 'tabFusion', plot3d: 'tabPlot3D', data: 'tabData', log: 'tabLog', auto: 'tabAuto' };
      if (map[tabKey]) tab.textContent = t(map[tabKey]);
    });
    // KPI labels
    const kpiMap = { kpiSyncDiff: 'kpiSync', kpiAlpha: 'kpiAlpha', kpiBeta: 'kpiBeta',
      kpiScale: 'kpiScale', kpiOffset: 'kpiOffset', kpiResid: 'kpiResid', kpiCommon: 'kpiCommon' };
    Object.keys(kpiMap).forEach(id => {
      const span = $$(id);
      if (!span) return;
      const label = span.parentElement.querySelector('label');
      if (label) label.textContent = t(kpiMap[id]);
    });
    if ($$('fusionQuality') && !lastFusion) $$('fusionQuality').textContent = t('fusionInit');
    // Plot toolbar buttons
    const plotBtns = { 'plot-reset-view': 'plotReset', 'plot-top': 'plotTop',
      'plot-front': 'plotFront', 'plot-side': 'plotSide', 'plot-iso': 'plotIso' };
    Object.keys(plotBtns).forEach(act => {
      const b = document.querySelector('.plot3d-toolbar [data-act="' + act + '"]');
      if (b) b.textContent = t(plotBtns[act]);
    });
    // Plot show-* checkboxes (next-of-kin span text)
    const showMap = { showPoints: 'showPoints', showLine: 'showLine', showAxes: 'showAxes' };
    Object.keys(showMap).forEach(id => {
      const cb = $$(id);
      if (cb) {
        const lbl = cb.closest('label');
        if (lbl) {
          const txtNode = Array.from(lbl.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim());
          if (txtNode) txtNode.nodeValue = ' ' + t(showMap[id]);
        }
      }
    });
    // Update meta strings if not loaded
    document.querySelectorAll('[id^="meta"]').forEach(el => {
      if (el.textContent === '未載入' || el.textContent === 'Not loaded') el.textContent = t('notLoaded');
    });
    // Origin / scale / pixDist "未設" texts
    ['originA','originB','scaleA','scaleB'].forEach(id => {
      const el = $$(id);
      if (el && (el.textContent === '未設' || el.textContent === 'not set')) el.textContent = t('notSet');
    });
    // Update language toggle button label to OPPOSITE language
    const tgl = $$('langToggleBtn');
    if (tgl) tgl.textContent = currentLang === 'zh' ? 'EN' : '中';
    // Modals
    const sm = document.querySelector('#scaleModal h3'); if (sm) sm.textContent = t('scaleModalTitle');
    const dm = document.querySelector('#demoModal h3'); if (dm) dm.textContent = t('demoModalTitle');
    // Scale modal body
    const scaleLbl = document.querySelector('#scaleModal .modal-body > label');
    if (scaleLbl && scaleLbl.firstChild && scaleLbl.firstChild.nodeType === 3) {
      scaleLbl.firstChild.nodeValue = t('scaleLabel');
    }
    const scaleOk = document.querySelector('#scaleModal [data-act="confirm-scale"]');
    if (scaleOk) scaleOk.textContent = t('confirm');
    const scaleCancel = document.querySelector('#scaleModal .modal-actions [data-act="close-scale"]');
    if (scaleCancel) scaleCancel.textContent = t('cancel');
    // Demo modal body — label text nodes precede their input/select controls
    const dIntro = document.querySelector('#demoModal .modal-body > p');
    if (dIntro) dIntro.textContent = t('demoIntro');
    const demoLabelMap = {
      demoScene: 'demoSceneLabel', demoFps: 'demoFpsLabel', demoDuration: 'demoDurationLabel',
      demoRes: 'demoResLabel', demoDistance: 'demoDistLabel', demoBall: 'demoBallLabel', demoNoise: 'demoNoiseLabel',
    };
    Object.keys(demoLabelMap).forEach(id => {
      const ctrl = $$(id);
      if (!ctrl) return;
      const lbl = ctrl.closest('label');
      if (lbl && lbl.firstChild && lbl.firstChild.nodeType === 3) lbl.firstChild.nodeValue = t(demoLabelMap[id]);
    });
    const dHint = document.querySelector('#demoModal label > input#demoDistance + span');
    if (dHint) dHint.textContent = t('demoDistHint');
    const dGen = document.querySelector('#demoModal [data-act="generate-demo"]');
    if (dGen) dGen.textContent = t('demoGenerate');
    const dCancel = document.querySelector('#demoModal .modal-actions [data-act="close-demo"]');
    if (dCancel) dCancel.textContent = t('cancel');
    // Demo scene options follow the current language
    if (typeof refreshDemoSceneLang === 'function') refreshDemoSceneLang();
    // Doc modal default title
    const dt = $$('docTitle'); if (dt && (dt.textContent === '文件' || dt.textContent === 'Document')) dt.textContent = t('docTitle');
    // Statusbar idle states
    const sFus = $$('statusFusion');
    if (sFus && (sFus.textContent === '融合: 未執行' || sFus.textContent === 'Fusion: not run')) sFus.textContent = t('statusFusionIdle');
    const sFf = $$('statusFfmpeg');
    if (sFf && (sFf.textContent.includes('偵測中') || sFf.textContent.includes('detecting'))) sFf.textContent = t('statusFfmpegDetecting');
    updatePlaneModeButton();
  }
  function setLang(lang) {
    currentLang = (lang === 'en') ? 'en' : 'zh';
    document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-Hant';
    applyI18n();
    if (typeof plot3d !== 'undefined' && plot3d) plot3d.render();
    if (desktop && desktop.setPrefs) desktop.setPrefs({ lang: currentLang });
  }

  // ---------- Theme toggle ----------
  function toggleTheme() {
    const cur = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    document.body.dataset.theme = cur;
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = cur === 'dark' ? '☀' : '☾';
    if (desktop && desktop.setTheme) desktop.setTheme(cur);
    if (typeof plot3d !== 'undefined') plot3d.render();
  }

  // ---------- Shortcuts help ----------
  const SHORTCUTS = [
    { keys: ['Ctrl+1'], desc: { zh: '載入相機 A 影片', en: 'Load Camera A video' } },
    { keys: ['Ctrl+2'], desc: { zh: '載入相機 B 影片', en: 'Load Camera B video' } },
    { keys: ['Ctrl+S'], desc: { zh: '儲存專案', en: 'Save project' } },
    { keys: ['Ctrl+O'], desc: { zh: '開啟專案', en: 'Open project' } },
    { keys: ['Ctrl+E'], desc: { zh: '匯出', en: 'Export' } },
    { keys: ['Ctrl+Z'], desc: { zh: '還原上一動', en: 'Undo' } },
    { keys: ['Ctrl+Y', 'Ctrl+Shift+Z'], desc: { zh: '重做下一動', en: 'Redo' } },
    { keys: ['Ctrl+T'], desc: { zh: '切換深色 / 淺色', en: 'Toggle theme' } },
    { keys: ['Ctrl++', 'Ctrl+='], desc: { zh: '放大目前影片視圖', en: 'Zoom in active video view' } },
    { keys: ['Ctrl+-'], desc: { zh: '縮小目前影片視圖', en: 'Zoom out active video view' } },
    { keys: ['Ctrl+0'], desc: { zh: '重設目前影片縮放', en: 'Reset active video zoom' } },
    { keys: ['Ctrl + 滾輪', 'Ctrl + Wheel'], desc: { zh: '以滑鼠位置細部縮放影片', en: 'Fine zoom video at cursor' } },
    { keys: ['Ctrl+L'], desc: { zh: '切換中文 / 英文', en: 'Toggle language' } },
    { keys: ['F5'], desc: { zh: '執行 3D 融合', en: 'Run 3D fusion' } },
    { keys: ['F6'], desc: { zh: '顯示 3D 軌跡圖', en: 'Show 3D trajectory plot' } },
    { keys: ['F7'], desc: { zh: '切換近似 2D 平面模式', en: 'Toggle approx. 2D plane mode' } },
    { keys: ['F4'], desc: { zh: '產生示範影片', en: 'Generate demo video' } },
    { keys: ['Tab'], desc: { zh: '切換相機版面 (並排 → A → B)', en: 'Cycle camera layout (split → A → B)' } },
    { keys: ['Space'], desc: { zh: '播放 / 暫停 (兩個視角)', en: 'Play / pause (both views)' } },
    { keys: ['→', 'A→ / B→ as L / D'], desc: { zh: '下一幀 (A: →, B: D)', en: 'Next frame (A: →, B: D)' } },
    { keys: ['←', 'A← / B← as J'], desc: { zh: '上一幀 (A: ←, B: J)', en: 'Previous frame (A: ←, B: J)' } },
    { keys: ['Shift+→', 'Shift+←'], desc: { zh: '快轉 / 倒退 10 幀 (兩個視角)', en: 'Jump ±10 frames (both views)' } },
    { keys: ['Home', 'End'], desc: { zh: '跳到第一幀 / 最後一幀 (兩個視角)', en: 'First / last frame (both views)' } },
    { keys: ['Delete'], desc: { zh: '清除目前幀的追蹤點 (兩個視角)', en: 'Clear current frame tracked point (both views)' } },
    { keys: ['T'], desc: { zh: '擷取模板 (Auto Track,兩個視角)', en: 'Capture template (Auto Track, both views)' } },
    { keys: ['N'], desc: { zh: '自動搜尋下一幀 (兩個視角)', en: 'Auto-search next frame (both views)' } },
    { keys: ['R'], desc: { zh: '連續執行 / 停止自動追蹤', en: 'Run / stop auto-track' } },
    { keys: ['Shift + click'], desc: { zh: '追蹤模式時略過智慧吸附', en: 'In track mode, bypass centroid snap' } },
    { keys: ['F1', '?'], desc: { zh: '顯示快捷鍵說明', en: 'Show keyboard shortcuts' } },
    { keys: ['Esc'], desc: { zh: '關閉對話框', en: 'Close dialog' } },
  ];
  function showShortcutsHelp() {
    let modal = document.getElementById('helpModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'helpModal';
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-card" style="width:min(640px,90vw)">
          <header><h3>${currentLang === 'zh' ? '鍵盤快捷鍵' : 'Keyboard shortcuts'}</h3>
            <button data-act="close-help">×</button></header>
          <div class="modal-body" id="helpModalBody"></div>
        </div>`;
      document.body.appendChild(modal);
      modal.querySelector('[data-act="close-help"]').addEventListener('click', () => { modal.hidden = true; });
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
    }
    const body = modal.querySelector('#helpModalBody');
    let html = '<table style="width:100%;font-size:13px;border-collapse:collapse">';
    for (const s of SHORTCUTS) {
      const keys = s.keys.map(k => `<kbd style="background:var(--panel-2);border:1px solid var(--border);border-radius:3px;padding:1px 6px;font-family:monospace;font-size:11px;margin-right:4px">${k}</kbd>`).join(' ');
      const desc = s.desc[currentLang] || s.desc.en;
      html += `<tr><td style="padding:6px 4px;width:42%">${keys}</td><td style="padding:6px 4px;color:var(--text)">${desc}</td></tr>`;
    }
    html += '</table>';
    body.innerHTML = html;
    modal.querySelector('h3').textContent = currentLang === 'zh' ? '鍵盤快捷鍵' : 'Keyboard shortcuts';
    modal.hidden = false;
  }

  // ---------- Logging / toast ----------
  const logEl = document.getElementById('logArea');
  function log(line) {
    const ts = new Date().toLocaleTimeString();
    logEl.textContent += `[${ts}] ${line}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  }
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function toast(msg, kind) {
    toastEl.textContent = msg;
    toastEl.className = 'toast ' + (kind || '');
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3500);
  }

  // ---------- View state ----------
  function makeView(slot) {
    const fullCanvas = document.createElement('canvas');
    return {
      slot,
      videoName: '',
      videoPath: '',
      fps: 30,
      frames: [],          // file URLs (jpg per frame)
      framePaths: [],      // absolute paths
      frameCount: 0,
      currentFrame: 0,
      zoom: 1,
      img: null,
      imgWidth: 0, imgHeight: 0,
      imgCache: new Map(), // frame index → Image
      origin: null,        // {px, py}
      scale: null,                // pxPerMeter (derived = scalePixelDistance / scaleMeters)
      scaleClicks: [],            // [{px, py}, {px, py}]
      pendingScalePixels: 0,
      scalePixelDistance: 0,      // pixel distance from the two calibration clicks (preserved across edits)
      scaleMeters: 1.0,           // user-stated real-world distance for the calibration segment
      syncFrame: 0,
      track: [],           // [{frame, px, py}]
      mode: 'track',
      playing: false,
      playTimer: null,
      fullCanvas,                                  // offscreen full-resolution canvas (for centroid pixel reads)
      fullCtx: fullCanvas.getContext('2d', { willReadFrequently: true }),
      snapEnabled: true,
      snapRadius: 20,
      snapMode: 'auto',
      lastSnap: null,                              // {origPx, origPy, snapPx, snapPy, t} for visual feedback
      // Auto Track (template matching)
      autoTemplate: null,
      autoTemplateBase: null,
      autoTemplateSize: 30,
      autoSearchRadius: 50,
      autoThreshold: 60,
      autoEvolve: 10,
      autoTether: 5,                               // % blend back to original template each frame
      autoXOnly: false,                            // restrict search to horizontal axis (1D motion)
      autoSubPixel: true,
      autoStopOnPoor: true,
      autoRunning: false,
      autoLastScore: null,
      pendingTemplateMark: false,                  // when true, next click captures template at that point
    };
  }

  const viewA = makeView('A');
  const viewB = makeView('B');
  let activeVideoView = viewA;
  function viewBySlot(slot) { return slot === 'A' ? viewA : viewB; }

  // ---------- Undo / Redo (mirrors 2D's history system) ----------
  const history = { undo: [], redo: [], limit: 50, applying: false };
  function deepClone(v) { return JSON.parse(JSON.stringify(v)); }
  function snapshotView(view) {
    return {
      origin: view.origin ? { px: view.origin.px, py: view.origin.py } : null,
      scale: view.scale,
      scalePixelDistance: view.scalePixelDistance,
      scaleMeters: view.scaleMeters,
      syncFrame: view.syncFrame,
      fps: view.fps,
      track: deepClone(view.track),
      mode: view.mode,
    };
  }
  function snapshot() {
    return { A: snapshotView(viewA), B: snapshotView(viewB), lang: currentLang, approxPlaneMode };
  }
  function restoreView(view, snap) {
    view.origin = snap.origin ? { px: snap.origin.px, py: snap.origin.py } : null;
    view.scale = snap.scale;
    view.scalePixelDistance = snap.scalePixelDistance || 0;
    view.scaleMeters = snap.scaleMeters || 1.0;
    view.syncFrame = snap.syncFrame || 0;
    view.fps = snap.fps || 30;
    view.track = deepClone(snap.track || []);
    view.mode = snap.mode || 'track';
  }
  function restoreFromSnapshot(s) {
    invalidateFusion();
    restoreView(viewA, s.A);
    restoreView(viewB, s.B);
    document.getElementById('fpsA').value = viewA.fps.toFixed(2);
    document.getElementById('fpsB').value = viewB.fps.toFixed(2);
    document.getElementById('syncA').value = viewA.syncFrame;
    document.getElementById('syncB').value = viewB.syncFrame;
    document.getElementById('knownDistA').value = viewA.scaleMeters;
    document.getElementById('knownDistB').value = viewB.scaleMeters;
    drawOverlay(viewA); drawOverlay(viewB);
    updateFrameLabel(viewA); updateFrameLabel(viewB);
    setApproxPlaneMode(!!s.approxPlaneMode);
    updateUndoRedoButtons();
  }
  function recordHistory() {
    if (history.applying) return;
    history.undo.push(snapshot());
    if (history.undo.length > history.limit) history.undo.shift();
    history.redo = [];
    updateUndoRedoButtons();
  }
  function undo() {
    if (!history.undo.length) return;
    history.applying = true;
    history.redo.push(snapshot());
    restoreFromSnapshot(history.undo.pop());
    history.applying = false;
    log('undo');
  }
  function redo() {
    if (!history.redo.length) return;
    history.applying = true;
    history.undo.push(snapshot());
    restoreFromSnapshot(history.redo.pop());
    history.applying = false;
    log('redo');
  }
  function updateUndoRedoButtons() {
    const u = document.getElementById('undoBtn');
    const r = document.getElementById('redoBtn');
    if (u) u.disabled = history.undo.length === 0;
    if (r) r.disabled = history.redo.length === 0;
  }

  // ---------- Image loading & rendering ----------
  function loadFrame(view, frameIdx) {
    return new Promise((resolve) => {
      if (frameIdx < 0 || frameIdx >= view.frames.length) { resolve(null); return; }
      if (view.imgCache.has(frameIdx)) { resolve(view.imgCache.get(frameIdx)); return; }
      const img = new Image();
      img.onload = () => {
        view.imgCache.set(frameIdx, img);
        if (view.imgCache.size > 60) {
          const firstKey = view.imgCache.keys().next().value;
          view.imgCache.delete(firstKey);
        }
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = view.frames[frameIdx];
    });
  }

  async function showFrame(view, frameIdx) {
    if (!view.frames.length) return;
    frameIdx = Math.max(0, Math.min(view.frames.length - 1, frameIdx));
    view.currentFrame = frameIdx;
    const img = await loadFrame(view, frameIdx);
    if (!img) return;
    view.img = img;
    view.imgWidth = img.naturalWidth;
    view.imgHeight = img.naturalHeight;
    if (view.fullCanvas.width !== img.naturalWidth || view.fullCanvas.height !== img.naturalHeight) {
      view.fullCanvas.width = img.naturalWidth;
      view.fullCanvas.height = img.naturalHeight;
    }
    view.fullCtx.drawImage(img, 0, 0);
    drawFrame(view);
    drawOverlay(view);
    updateFrameLabel(view);
  }

  function frameCanvas(view) { return document.getElementById('canvas' + view.slot); }
  function overlayCanvas(view) { return document.getElementById('overlay' + view.slot); }

  function drawFrame(view) {
    const canvas = frameCanvas(view);
    const overlay = overlayCanvas(view);
    if (!view.img) return;
    const stage = canvas.parentElement;
    const stageW = stage.clientWidth;
    const stageH = stage.clientHeight;
    const fitRatio = Math.min(stageW / view.imgWidth, stageH / view.imgHeight);
    const ratio = fitRatio * (view.zoom || 1);
    const drawW = Math.floor(view.imgWidth * ratio);
    const drawH = Math.floor(view.imgHeight * ratio);
    canvas.width = drawW;
    canvas.height = drawH;
    overlay.width = drawW;
    overlay.height = drawH;
    canvas.style.width = drawW + 'px';
    canvas.style.height = drawH + 'px';
    overlay.style.width = drawW + 'px';
    overlay.style.height = drawH + 'px';
    canvas.style.left = Math.max(0, Math.floor((stageW - drawW) / 2)) + 'px';
    canvas.style.top = Math.max(0, Math.floor((stageH - drawH) / 2)) + 'px';
    overlay.style.left = canvas.style.left;
    overlay.style.top = canvas.style.top;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(view.img, 0, 0, drawW, drawH);
  }

  function setActiveVideoView(view) {
    activeVideoView = view || activeVideoView || viewA;
  }

  function setVideoZoom(view, value, anchorEvent, silent) {
    const nextZoom = Math.max(0.25, Math.min(6, Number(value) || 1));
    const stage = document.getElementById('stage' + view.slot);
    const overlay = overlayCanvas(view);
    let anchor = null;

    if (stage && view.img && overlay.width) {
      const stageRect = stage.getBoundingClientRect();
      const overlayRect = overlay.getBoundingClientRect();
      const anchorClientX = anchorEvent ? anchorEvent.clientX : stageRect.left + stage.clientWidth / 2;
      const anchorClientY = anchorEvent ? anchorEvent.clientY : stageRect.top + stage.clientHeight / 2;
      anchor = {
        relX: (anchorClientX - overlayRect.left) / Math.max(1, overlayRect.width),
        relY: (anchorClientY - overlayRect.top) / Math.max(1, overlayRect.height),
        stageX: anchorClientX - stageRect.left,
        stageY: anchorClientY - stageRect.top,
      };
      anchor.relX = Math.max(0, Math.min(1, anchor.relX));
      anchor.relY = Math.max(0, Math.min(1, anchor.relY));
    }

    view.zoom = nextZoom;
    if (view.img) {
      drawFrame(view);
      drawOverlay(view);
      if (stage && anchor) {
        const left = parseFloat(overlay.style.left) || 0;
        const top = parseFloat(overlay.style.top) || 0;
        stage.scrollLeft = Math.max(0, left + anchor.relX * overlay.clientWidth - anchor.stageX);
        stage.scrollTop = Math.max(0, top + anchor.relY * overlay.clientHeight - anchor.stageY);
      }
    }
    updateFrameLabel(view);
    if (!silent) toast(`${t('cameraWord')} ${view.slot} ${t('zoomWord')} ${Math.round(view.zoom * 100)}%`, 'good');
  }

  function zoomVideoBy(view, factor, anchorEvent, silent) {
    setVideoZoom(view, (view.zoom || 1) * factor, anchorEvent, silent);
  }

  function imgToCanvasCoord(view, ipx, ipy) {
    const canvas = frameCanvas(view);
    const sx = canvas.width / view.imgWidth;
    const sy = canvas.height / view.imgHeight;
    return { cx: ipx * sx, cy: ipy * sy };
  }
  function canvasToImgCoord(view, cx, cy) {
    const canvas = frameCanvas(view);
    const sx = view.imgWidth / canvas.width;
    const sy = view.imgHeight / canvas.height;
    return { px: cx * sx, py: cy * sy };
  }

  function drawOverlay(view) {
    const canvas = overlayCanvas(view);
    if (!canvas.width || !canvas.height) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (view.origin) {
      const c = imgToCanvasCoord(view, view.origin.px, view.origin.py);
      ctx.strokeStyle = 'rgba(255, 200, 50, 0.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(c.cx - 10, c.cy); ctx.lineTo(c.cx + 10, c.cy);
      ctx.moveTo(c.cx, c.cy - 10); ctx.lineTo(c.cx, c.cy + 10); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 200, 50, 0.95)';
      ctx.font = '11px monospace';
      ctx.fillText('O', c.cx + 6, c.cy - 6);

      if (view.scale) {
        const vertName = 'Z';
        ctx.strokeStyle = 'rgba(255, 200, 50, 0.5)';
        ctx.beginPath(); ctx.moveTo(c.cx, 0); ctx.lineTo(c.cx, canvas.height);
        ctx.moveTo(0, c.cy); ctx.lineTo(canvas.width, c.cy); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 200, 50, 0.95)';
        if (view.slot === 'B') {
          ctx.fillText('+Y', 4, c.cy - 4);
          ctx.fillText('-Y', canvas.width - 22, c.cy - 4);
        } else {
          ctx.fillText('+X', canvas.width - 18, c.cy - 4);
        }
        ctx.fillText('+' + vertName, c.cx + 4, 14);
      }
    }

    if (view.scaleClicks.length) {
      ctx.strokeStyle = 'rgba(50, 200, 255, 0.95)';
      ctx.fillStyle = 'rgba(50, 200, 255, 0.95)';
      ctx.lineWidth = 1.5;
      for (const cp of view.scaleClicks) {
        const c = imgToCanvasCoord(view, cp.px, cp.py);
        ctx.beginPath(); ctx.arc(c.cx, c.cy, 4, 0, Math.PI * 2); ctx.fill();
      }
      if (view.scaleClicks.length === 2) {
        const a = imgToCanvasCoord(view, view.scaleClicks[0].px, view.scaleClicks[0].py);
        const b = imgToCanvasCoord(view, view.scaleClicks[1].px, view.scaleClicks[1].py);
        ctx.beginPath(); ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); ctx.stroke();
      }
    }

    const trackPoint = view.track.find(p => p.frame === view.currentFrame);
    ctx.strokeStyle = 'rgba(40, 130, 220, 0.95)';
    ctx.fillStyle = 'rgba(40, 130, 220, 0.95)';
    ctx.lineWidth = 1.2;
    if (view.track.length >= 2) {
      ctx.beginPath();
      let started = false;
      for (const p of view.track) {
        const c = imgToCanvasCoord(view, p.px, p.py);
        if (!started) { ctx.moveTo(c.cx, c.cy); started = true; }
        else ctx.lineTo(c.cx, c.cy);
      }
      ctx.stroke();
    }
    for (const p of view.track) {
      const c = imgToCanvasCoord(view, p.px, p.py);
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (trackPoint) {
      const c = imgToCanvasCoord(view, trackPoint.px, trackPoint.py);
      ctx.strokeStyle = 'rgba(255, 80, 80, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.cx, c.cy, 6, 0, Math.PI * 2); ctx.stroke();
    }

    if (view.lastSnap) {
      const o = imgToCanvasCoord(view, view.lastSnap.origPx, view.lastSnap.origPy);
      const s = imgToCanvasCoord(view, view.lastSnap.snapPx, view.lastSnap.snapPy);
      ctx.strokeStyle = 'rgba(120, 230, 120, 0.95)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(o.cx, o.cy); ctx.lineTo(s.cx, s.cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(120, 230, 120, 0.95)';
      ctx.beginPath(); ctx.arc(o.cx, o.cy, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(120, 230, 120, 0.4)';
      ctx.beginPath(); ctx.arc(s.cx, s.cy, 8, 0, Math.PI * 2); ctx.fill();
    }
  }

  function updateFrameLabel(view) {
    document.getElementById('frameLabel' + view.slot).textContent =
      `${view.currentFrame} / ${Math.max(0, view.frames.length - 1)}`;
    document.getElementById('seek' + view.slot).max = Math.max(0, view.frames.length - 1);
    document.getElementById('seek' + view.slot).value = view.currentFrame;
    document.getElementById('trackCount' + view.slot).textContent = view.track.length;
    document.getElementById('origin' + view.slot).textContent =
      view.origin ? `(${view.origin.px.toFixed(0)}, ${view.origin.py.toFixed(0)})` : '未設';
    document.getElementById('scale' + view.slot).textContent =
      view.scale ? `${view.scale.toFixed(2)} px/m` : '未設';
    document.getElementById('pixDist' + view.slot).textContent =
      view.scalePixelDistance > 0 ? `${view.scalePixelDistance.toFixed(1)}` : '—';
    const zoomText = `${Math.round((view.zoom || 1) * 100)}%`;
    document.getElementById('meta' + view.slot).textContent =
      view.videoName ? `${view.videoName} · ${view.frameCount} 幀 · ${view.fps.toFixed(2)} fps · ${zoomText}` : '未載入';
  }

  // ---------- Calibration & tracking interaction ----------
  function handleClick(view, evt) {
    setActiveVideoView(view);
    const overlay = overlayCanvas(view);
    if (!overlay.width) return;
    const rect = overlay.getBoundingClientRect();
    const cx = evt.clientX - rect.left;
    const cy = evt.clientY - rect.top;
    const { px, py } = canvasToImgCoord(view, cx, cy);

    // Pending template mark intercepts before any other handler.
    if (view.pendingTemplateMark) {
      view.pendingTemplateMark = false;
      const stage = document.getElementById('stage' + view.slot);
      if (stage) stage.classList.remove('marking-template');
      recordHistory();
      // Add a tracked point at this position (so prediction works)
      const idx = view.track.findIndex(p => p.frame === view.currentFrame);
      if (idx >= 0) view.track[idx] = { frame: view.currentFrame, px, py };
      else view.track.push({ frame: view.currentFrame, px, py });
      view.track.sort((a, b) => a.frame - b.frame);
      // Now capture template at that exact position
      const sz = Math.max(8, Math.round(view.autoTemplateSize));
      const half = sz / 2;
      const left = Math.round(px - half);
      const top  = Math.round(py - half);
      if (left < 0 || top < 0 || left + sz >= view.fullCanvas.width || top + sz >= view.fullCanvas.height) {
        toast('Template out of frame; pick a point further from the edge', 'warn');
      } else {
        const data = view.fullCtx.getImageData(left, top, sz, sz);
        view.autoTemplate     = data;
        view.autoTemplateBase = new ImageData(new Uint8ClampedArray(data.data), sz, sz);
        view.autoLastScore = 100;
        // Update template preview
        const c = document.getElementById('autoTplPreview' + view.slot);
        if (c) {
          c.width = sz; c.height = sz;
          c.getContext('2d').putImageData(data, 0, 0);
        }
        updateAutoStatus(view);
        log(`Cam ${view.slot}: template captured at frame ${view.currentFrame}, position (${px.toFixed(1)}, ${py.toFixed(1)})`);
        toast(`Cam ${view.slot}: template captured`, 'good');
      }
      drawOverlay(view);
      updateFrameLabel(view);
      return;
    }

    if (view.mode === 'origin') {
      recordHistory();
      view.origin = { px, py };
      log(`相機 ${view.slot}: 原點設於 (${px.toFixed(1)}, ${py.toFixed(1)})`);
      drawOverlay(view);
      return;
    }
    if (view.mode === 'scale') {
      view.scaleClicks.push({ px, py });
      drawOverlay(view);
      if (view.scaleClicks.length === 2) {
        const dx = view.scaleClicks[1].px - view.scaleClicks[0].px;
        const dy = view.scaleClicks[1].py - view.scaleClicks[0].py;
        view.pendingScalePixels = Math.hypot(dx, dy);
        openScaleModal(view);
      }
      return;
    }
    if (view.mode === 'track') {
      let finalPx = px, finalPy = py;
      const wantSnap = view.snapEnabled && !evt.shiftKey && Centroid && view.fullCanvas.width > 0;
      if (wantSnap) {
        try {
          const snapped = Centroid.snap(view.fullCtx, px, py, view.snapRadius, view.snapMode);
          if (snapped) {
            finalPx = snapped.x;
            finalPy = snapped.y;
            const token = { origPx: px, origPy: py, snapPx: snapped.x, snapPy: snapped.y, t: Date.now(), mode: snapped.mode };
            view.lastSnap = token;
            setTimeout(() => {
              if (view.lastSnap === token) {
                view.lastSnap = null;
                drawOverlay(view);    // overlay only — does not touch frame image
              }
            }, 600);
          }
        } catch (err) {
          console.warn('Centroid snap failed, using raw click:', err.message);
        }
      }
      recordHistory();
      const idx = view.track.findIndex(p => p.frame === view.currentFrame);
      if (idx >= 0) view.track[idx] = { frame: view.currentFrame, px: finalPx, py: finalPy };
      else view.track.push({ frame: view.currentFrame, px: finalPx, py: finalPy });
      view.track.sort((a, b) => a.frame - b.frame);
      drawOverlay(view);
      updateFrameLabel(view);
      const next = view.currentFrame + 1;
      if (next < view.frames.length) showFrame(view, next);
    }
  }

  function openScaleModal(view) {
    pendingScaleView = view;
    document.getElementById('scaleModal').hidden = false;
    document.getElementById('scaleInput').focus();
  }
  let pendingScaleView = null;
  function confirmScale() {
    if (!pendingScaleView) return;
    const meters = parseFloat(document.getElementById('scaleInput').value);
    if (!Number.isFinite(meters) || meters <= 0) {
      toast('請輸入正數距離', 'warn');
      return;
    }
    recordHistory();
    pendingScaleView.scalePixelDistance = pendingScaleView.pendingScalePixels;
    pendingScaleView.scaleMeters = meters;
    pendingScaleView.scale = pendingScaleView.scalePixelDistance / meters;
    log(`相機 ${pendingScaleView.slot}: 像素距離 ${pendingScaleView.scalePixelDistance.toFixed(1)} px = ${meters} m → ${pendingScaleView.scale.toFixed(2)} px/m`);
    pendingScaleView.scaleClicks = [];
    pendingScaleView.pendingScalePixels = 0;
    document.getElementById('knownDist' + pendingScaleView.slot).value = meters;
    drawOverlay(pendingScaleView);
    updateFrameLabel(pendingScaleView);
    closeScaleModal();
  }
  function closeScaleModal() {
    if (pendingScaleView) {
      pendingScaleView.scaleClicks = [];
      drawOverlay(pendingScaleView);
    }
    pendingScaleView = null;
    document.getElementById('scaleModal').hidden = true;
  }

  // ---------- Real-world conversion ----------
  function pixelsToReal(view, px, py) {
    if (!view.origin || !view.scale) return null;
    const horizMeters = (px - view.origin.px) / view.scale;
    const vertMeters = (view.origin.py - py) / view.scale;   // y axis flipped
    return { horiz: horizMeters, vert: vertMeters };
  }

  function buildCalibratedTrackA() {
    const out = [];
    for (const p of viewA.track) {
      const real = pixelsToReal(viewA, p.px, p.py);
      if (!real) continue;
      const t = (p.frame - viewA.syncFrame) / viewA.fps;
      out.push({ frame: p.frame, t, x: real.horiz, z: real.vert });
    }
    return out;
  }
  function buildCalibratedTrackB() {
    const out = [];
    for (const p of viewB.track) {
      const real = pixelsToReal(viewB, p.px, p.py);
      if (!real) continue;
      const t = (p.frame - viewB.syncFrame) / viewB.fps;
      // Camera B is placed on +X and looks toward -X. In this lab convention,
      // the YZ image horizontal axis is opposite to world +Y, so flip it here.
      out.push({ frame: p.frame, t, y: -real.horiz, z: real.vert });
    }
    return out;
  }

  // ---------- Auto Track (template matching) ----------
  function captureTemplate(view) {
    if (!view.fullCanvas.width) { toast('No frame loaded', 'warn'); return false; }
    const pt = view.track.find(p => p.frame === view.currentFrame);
    if (!pt) { toast('Click a tracked point on the current frame first', 'warn'); return false; }
    const sz = Math.max(8, Math.round(view.autoTemplateSize));
    const half = sz / 2;
    const left = Math.round(pt.px - half);
    const top  = Math.round(pt.py - half);
    if (left < 0 || top < 0 || left + sz >= view.fullCanvas.width || top + sz >= view.fullCanvas.height) {
      toast('Template out of frame; pick a point further from the edge', 'warn');
      return false;
    }
    const data = view.fullCtx.getImageData(left, top, sz, sz);
    view.autoTemplate     = data;
    view.autoTemplateBase = new ImageData(new Uint8ClampedArray(data.data), sz, sz);
    view.autoLastScore = 100;
    log(`Cam ${view.slot}: template captured at frame ${view.currentFrame} (${sz}×${sz} px)`);
    return true;
  }

  // ---------- Template matching core (v2: cached region + ZNCC) ----------
  //
  // The original matcher issued one getImageData() per candidate (thousands
  // of GPU readbacks per frame) and compared raw RGB with SSD, which is
  // brittle under exposure / lighting changes and produced scores crammed
  // into the 95-100 range. v2 reads the search window ONCE per frame and
  // scores with zero-mean normalized cross-correlation (ZNCC): invariant to
  // uniform brightness/contrast shifts, and the 0-100 score is meaningful,
  // so the stop threshold behaves consistently across videos.

  function templateGray(imageData) {
    const d = imageData.data;
    const n = imageData.width * imageData.height;
    const g = new Float32Array(n);
    let mean = 0;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
      mean += g[i];
    }
    mean /= n;
    let ss = 0;
    for (let i = 0; i < n; i++) { g[i] -= mean; ss += g[i] * g[i]; }
    return { g, norm: Math.sqrt(ss) };
  }

  // Read the whole search window once and return a ZNCC scorer over it.
  // Returns null if the window is unusable (clipped below template size,
  // or the template is featureless).
  function makeTemplateScorer(view, center, r) {
    const t = view.autoTemplate;
    if (!t) return null;
    const sz = t.width;
    const half = sz / 2;
    const W = view.fullCanvas.width, H = view.fullCanvas.height;
    const left = Math.max(0, Math.round(center.x - r - half) - 1);
    const top  = Math.max(0, Math.round(center.y - r - half) - 1);
    const right  = Math.min(W, Math.round(center.x + r - half) + sz + 1);
    const bottom = Math.min(H, Math.round(center.y + r - half) + sz + 1);
    const w = right - left, h = bottom - top;
    if (w < sz || h < sz) return null;
    const data = view.fullCtx.getImageData(left, top, w, h).data;
    const gray = new Float32Array(w * h);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
    }
    const tpl = templateGray(t);
    if (tpl.norm < 1e-3) return null; // featureless template — nothing to match
    const tplG = tpl.g, tplNorm = tpl.norm, n = sz * sz;
    // Score a candidate centered at image coords (x, y). 0-100, ZNCC-based.
    return function scoreAt(x, y) {
      const lx = Math.round(x - half) - left;
      const ly = Math.round(y - half) - top;
      if (lx < 0 || ly < 0 || lx + sz > w || ly + sz > h) return -Infinity;
      let mean = 0;
      for (let ty = 0; ty < sz; ty++) {
        let idx = (ly + ty) * w + lx;
        for (let tx = 0; tx < sz; tx++, idx++) mean += gray[idx];
      }
      mean /= n;
      let dot = 0, ss = 0, k = 0;
      for (let ty = 0; ty < sz; ty++) {
        let idx = (ly + ty) * w + lx;
        for (let tx = 0; tx < sz; tx++, idx++, k++) {
          const v = gray[idx] - mean;
          dot += v * tplG[k];
          ss += v * v;
        }
      }
      if (ss < 1e-6) return -Infinity; // flat candidate (e.g. blank wall)
      const zncc = dot / (tplNorm * Math.sqrt(ss));
      return Math.max(0, Math.min(100, zncc * 100));
    };
  }

  function predictNext(view, nextFrame) {
    const sorted = view.track.filter(p => p.frame < nextFrame).sort((a, b) => a.frame - b.frame);
    if (!sorted.length) return null;
    if (sorted.length === 1) return { x: sorted[0].px, y: sorted[0].py };
    const last = sorted[sorted.length - 1];
    const prev = sorted[sorted.length - 2];
    const dt = Math.max(1, last.frame - prev.frame);
    return {
      x: last.px + (last.px - prev.px) * (nextFrame - last.frame) / dt,
      y: last.py + (last.py - prev.py) * (nextFrame - last.frame) / dt,
    };
  }

  function parabolicRefine(scoreAt, xi, yi) {
    const ix = Math.round(xi), iy = Math.round(yi);
    const cc = scoreAt(ix, iy);
    const left = scoreAt(ix - 1, iy);
    const right = scoreAt(ix + 1, iy);
    const up = scoreAt(ix, iy - 1);
    const down = scoreAt(ix, iy + 1);
    if (![cc, left, right, up, down].every(Number.isFinite)) return null;
    const dx = (left - 2 * cc + right) !== 0 ? 0.5 * (left - right) / (left - 2 * cc + right) : 0;
    const dy = (up - 2 * cc + down)    !== 0 ? 0.5 * (up - down)    / (up - 2 * cc + down)    : 0;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return null;
    return { x: ix + dx, y: iy + dy };
  }

  function evolveTemplate(view, cx, cy) {
    if (!view.autoTemplate) return;
    const sz = view.autoTemplate.width;
    const half = sz / 2;
    const left = Math.round(cx - half);
    const top  = Math.round(cy - half);
    if (left < 0 || top < 0 || left + sz >= view.fullCanvas.width || top + sz >= view.fullCanvas.height) return;
    const fresh = view.fullCtx.getImageData(left, top, sz, sz);
    const ev = Math.max(0, Math.min(1, view.autoEvolve / 100));
    const te = Math.max(0, Math.min(1, view.autoTether / 100));
    const cur = view.autoTemplate.data;
    const base = view.autoTemplateBase.data;
    const fr = fresh.data;
    for (let i = 0; i < cur.length; i += 4) {
      // First blend toward fresh match (drift), then tether toward original
      cur[i]     = cur[i]     * (1 - ev) + fr[i]     * ev;
      cur[i + 1] = cur[i + 1] * (1 - ev) + fr[i + 1] * ev;
      cur[i + 2] = cur[i + 2] * (1 - ev) + fr[i + 2] * ev;
      cur[i]     = cur[i]     * (1 - te) + base[i]     * te;
      cur[i + 1] = cur[i + 1] * (1 - te) + base[i + 1] * te;
      cur[i + 2] = cur[i + 2] * (1 - te) + base[i + 2] * te;
      cur[i + 3] = 255;
    }
  }

  async function autoSearchNext(view) {
    if (!view.autoTemplate) { toast('Capture a template first', 'warn'); return false; }
    const nextFrame = view.currentFrame + 1;
    if (nextFrame >= view.frames.length) return false;
    await showFrame(view, nextFrame);
    const center = predictNext(view, nextFrame) || { x: view.fullCanvas.width / 2, y: view.fullCanvas.height / 2 };
    const r = view.autoSearchRadius;
    const scoreAt = makeTemplateScorer(view, center, r);
    if (!scoreAt) {
      log(`Cam ${view.slot}: search window unusable at frame ${nextFrame} (too close to edge, or featureless template)`);
      return false;
    }
    let best = { x: center.x, y: center.y, score: -Infinity };
    if (view.autoXOnly) {
      // 1D search along horizontal axis only
      for (let x = center.x - r; x <= center.x + r; x += 1) {
        const s = scoreAt(x, center.y);
        if (s > best.score) { best = { x, y: center.y, score: s }; }
      }
    } else {
      // 2D search: coarse step 2, then fine refinement
      for (let y = center.y - r; y <= center.y + r; y += 2) {
        for (let x = center.x - r; x <= center.x + r; x += 2) {
          const s = scoreAt(x, y);
          if (s > best.score) { best = { x, y, score: s }; }
        }
      }
      const coarse = { ...best };
      for (let y = coarse.y - 2; y <= coarse.y + 2; y++) {
        for (let x = coarse.x - 2; x <= coarse.x + 2; x++) {
          const s = scoreAt(x, y);
          if (s > best.score) { best = { x, y, score: s }; }
        }
      }
    }
    if (view.autoSubPixel) {
      const ref = parabolicRefine(scoreAt, best.x, best.y);
      if (ref) { best.x = ref.x; best.y = ref.y; }
    }
    view.autoLastScore = best.score;
    if (best.score < view.autoThreshold && view.autoStopOnPoor) {
      log(`Cam ${view.slot}: auto-track score ${best.score.toFixed(1)} < threshold ${view.autoThreshold}, stopped at frame ${nextFrame}`);
      return false;
    }
    const idx = view.track.findIndex(p => p.frame === nextFrame);
    if (idx >= 0) view.track[idx] = { frame: nextFrame, px: best.x, py: best.y };
    else view.track.push({ frame: nextFrame, px: best.x, py: best.y });
    view.track.sort((a, b) => a.frame - b.frame);
    if (view.autoEvolve > 0) evolveTemplate(view, best.x, best.y);
    drawOverlay(view);
    updateFrameLabel(view);
    return true;
  }

  function updateAutoStatus(view) {
    const el = document.getElementById('autoStatus' + view.slot);
    if (!el) return;
    if (!view.autoTemplate) { el.textContent = 'Status: not ready'; return; }
    const score = view.autoLastScore != null ? view.autoLastScore.toFixed(1) : '—';
    el.textContent = `Status: template OK (${view.autoTemplate.width}x${view.autoTemplate.height}px), last score = ${score} (threshold ${view.autoThreshold})`;
  }

  async function runAutoTrack(view) {
    if (view.autoRunning) { view.autoRunning = false; return; }
    view.autoRunning = true;
    while (view.autoRunning && view.currentFrame + 1 < view.frames.length) {
      const ok = await autoSearchNext(view);
      if (!ok) break;
      await new Promise(r => setTimeout(r, 0));
    }
    view.autoRunning = false;
    log(`Cam ${view.slot}: auto-track stopped at frame ${view.currentFrame}`);
  }

  // ---------- Fusion & 3D plot ----------
  let lastFusion = null;

  function runFusion() {
    if (!viewA.origin || !viewA.scale) { toast('相機 A 尚未完成原點/比例尺校正', 'warn'); return; }
    if (!viewB.origin || !viewB.scale) { toast('相機 B 尚未完成原點/比例尺校正', 'warn'); return; }
    if (viewA.track.length < 2) { toast('相機 A 追蹤點 < 2', 'warn'); return; }
    if (viewB.track.length < 2) { toast('相機 B 追蹤點 < 2', 'warn'); return; }

    const trackA = buildCalibratedTrackA();
    const trackB = buildCalibratedTrackB();
    const result = Fusion.fuse(trackA, trackB, { planeMode: approxPlaneMode, lang: currentLang });
    if (!result.ok) {
      toast(result.message, 'error');
      log('融合失敗: ' + result.message);
      return;
    }
    lastFusion = result;
    log(`融合完成: ${result.quality.commonFrames} 個共同幀,Z 殘差 RMS = ${(result.quality.residRMS * 1000).toFixed(2)} mm${approxPlaneMode ? ' (近似 2D 平面模式)' : ''}`);
    showFusionSummary(result);
    populateDataTable(result.fused);
    plot3d.setData(result.fused);
    document.getElementById('statusFusion').textContent =
      `${t('statusFusionRunPrefix')} (${result.quality.commonFrames} ${t('framesUnit')}, RMS ${(result.quality.residRMS * 1000).toFixed(1)} mm)`;
    toast(t('toastFusionDone'), 'good');
  }

  function showFusionSummary(result) {
    const p = result.params, q = result.quality;
    document.getElementById('kpiSyncDiff').textContent = `A:${viewA.syncFrame}  B:${viewB.syncFrame}`;
    document.getElementById('kpiAlpha').textContent = q.fitAlpha ? p.alpha.toExponential(3) : 'N/A';
    document.getElementById('kpiBeta').textContent = q.fitBeta ? p.beta.toExponential(3) : 'N/A';
    document.getElementById('kpiScale').textContent = p.scale.toFixed(4);
    document.getElementById('kpiOffset').textContent = p.offset.toFixed(4) + ' m';
    document.getElementById('kpiResid').textContent = (q.residRMS * 1000).toFixed(2) + ' mm';
    document.getElementById('kpiCommon').textContent = q.commonFrames;
    document.getElementById('fusionQuality').textContent = Fusion.summary(result, currentLang);
  }

  function populateDataTable(fused) {
    const thead = document.querySelector('#dataTable thead');
    const tbody = document.querySelector('#dataTable tbody');
    const cols = ['t', 'X', 'Y', 'Z', 'vx', 'vy', 'vz', 'speed', 'z_resid'];
    thead.innerHTML = '<tr>' + cols.map(c => `<th>${c}</th>`).join('') + '</tr>';
    const rows = fused.map(p =>
      '<tr>' + cols.map(c => `<td>${Number(p[c]).toFixed(c === 't' ? 3 : 4)}</td>`).join('') + '</tr>'
    ).join('');
    tbody.innerHTML = rows;
    document.getElementById('dataInfo').textContent = `共 ${fused.length} 列`;
  }

  // ---------- 3D plot setup ----------
  const plot3dCanvas = document.getElementById('plot3dCanvas');
  const plot3d = Plot3D.create(plot3dCanvas);

  document.getElementById('showPoints').addEventListener('change', (e) => plot3d.setShowPoints(e.target.checked));
  document.getElementById('showLine').addEventListener('change', (e) => plot3d.setShowLine(e.target.checked));
  document.getElementById('showAxes').addEventListener('change', (e) => plot3d.setShowAxes(e.target.checked));
  document.querySelectorAll('.plot3d-toolbar [data-act]').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'plot-reset-view') plot3d.resetView();
      else if (act === 'plot-top') plot3d.setView(0, Math.PI / 2 - 0.05);
      else if (act === 'plot-front') plot3d.setView(0, 0);
      else if (act === 'plot-side') plot3d.setView(-Math.PI / 2, 0);
      else if (act === 'plot-iso') plot3d.setView(-0.6, 0.5);
    });
  });

  // ---------- Tabs ----------
  document.querySelectorAll('.bottom-tabs .tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.bottom-tabs .tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      const target = document.querySelector(`.tab-panel[data-panel="${tab.dataset.tab}"]`);
      if (target) target.classList.add('active');
      if (tab.dataset.tab === 'plot3d') plot3d.render();
    });
  });

  // ---------- Per-view UI wiring ----------
  function wireViewControls(view) {
    const stage = document.getElementById('stage' + view.slot);
    const overlay = overlayCanvas(view);
    if (stage) {
      stage.addEventListener('mouseenter', () => setActiveVideoView(view));
      stage.addEventListener('click', () => setActiveVideoView(view));
      stage.addEventListener('wheel', (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        setActiveVideoView(view);
        zoomVideoBy(view, e.deltaY < 0 ? 1.1 : 0.9, e, true);
      }, { passive: false });
    }
    overlay.addEventListener('click', (e) => handleClick(view, e));

    document.querySelectorAll(`input[name="mode${view.slot}"]`).forEach(radio => {
      radio.addEventListener('change', () => {
        view.mode = radio.value;
        view.scaleClicks = [];
        drawOverlay(view);
      });
    });

    document.querySelector(`button[data-slot="${view.slot}"][data-act="prev"]`).addEventListener('click', () => showFrame(view, view.currentFrame - 1));
    document.querySelector(`button[data-slot="${view.slot}"][data-act="next"]`).addEventListener('click', () => showFrame(view, view.currentFrame + 1));
    document.querySelector(`button[data-slot="${view.slot}"][data-act="play"]`).addEventListener('click', () => togglePlay(view));
    document.querySelector(`button[data-slot="${view.slot}"][data-act="set-sync"]`).addEventListener('click', () => {
      view.syncFrame = view.currentFrame;
      document.getElementById('sync' + view.slot).value = view.currentFrame;
      log(`相機 ${view.slot}: 同步幀設為 ${view.currentFrame}`);
    });
    document.querySelector(`button[data-slot="${view.slot}"][data-act="reset-track"]`).addEventListener('click', () => {
      view.track = [];
      drawOverlay(view);
      updateFrameLabel(view);
      log(`相機 ${view.slot}: 追蹤點已清除`);
    });

    document.getElementById('seek' + view.slot).addEventListener('input', (e) => {
      showFrame(view, parseInt(e.target.value, 10) || 0);
    });
    document.getElementById('fps' + view.slot).addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v) && v > 0) view.fps = v;
    });
    document.getElementById('sync' + view.slot).addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (Number.isFinite(v) && v >= 0) view.syncFrame = v;
    });

    document.getElementById('snap' + view.slot).addEventListener('change', (e) => {
      view.snapEnabled = e.target.checked;
    });
    document.getElementById('snapR' + view.slot).addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (Number.isFinite(v) && v >= 5) view.snapRadius = v;
    });
    document.getElementById('snapMode' + view.slot).addEventListener('change', (e) => {
      view.snapMode = e.target.value;
    });

    // Auto Track wiring
    const slot = view.slot;
    const get = (id) => document.getElementById(id);
    if (get('autoTpl' + slot)) {
      get('autoTpl' + slot).addEventListener('change', (e) => { view.autoTemplateSize = Math.max(8, parseInt(e.target.value, 10) || 30); });
      get('autoSr'  + slot).addEventListener('change', (e) => { view.autoSearchRadius = Math.max(8, parseInt(e.target.value, 10) || 50); });
      get('autoTh'  + slot).addEventListener('change', (e) => { view.autoThreshold    = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 60)); });
      get('autoEv'  + slot).addEventListener('change', (e) => { view.autoEvolve       = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 10)); });
      if (get('autoTe' + slot)) get('autoTe' + slot).addEventListener('change', (e) => { view.autoTether = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 5)); });
      get('autoSub' + slot).addEventListener('change', (e) => { view.autoSubPixel     = e.target.checked; });
      if (get('autoXO' + slot)) get('autoXO' + slot).addEventListener('change', (e) => { view.autoXOnly = e.target.checked; });
      if (get('autoSt' + slot)) get('autoSt' + slot).addEventListener('change', (e) => { view.autoStopOnPoor = e.target.checked; });
      const drawTplPreview = () => {
        const c = get('autoTplPreview' + slot);
        if (!c || !view.autoTemplate) return;
        c.width = view.autoTemplate.width;
        c.height = view.autoTemplate.height;
        c.getContext('2d').putImageData(view.autoTemplate, 0, 0);
      };
      const markBtn = document.querySelector(`button[data-slot="${slot}"][data-act="auto-mark"]`);
      if (markBtn) {
        markBtn.addEventListener('click', () => {
          // Cancel any other pending mark
          if (slot === 'A') viewB.pendingTemplateMark = false;
          else viewA.pendingTemplateMark = false;
          document.querySelectorAll('.video-stage').forEach(s => s.classList.remove('marking-template'));
          // Activate mark mode for this view
          view.pendingTemplateMark = true;
          const stage = document.getElementById('stage' + slot);
          if (stage) stage.classList.add('marking-template');
          // Force track mode (so click handler not in scale/origin)
          view.mode = 'track';
          const radio = document.querySelector(`input[name="mode${slot}"][value="track"]`);
          if (radio) radio.checked = true;
          toast(`Cam ${slot}: click on the object in the video to mark its template`, 'good');
        });
      }
      document.querySelector(`button[data-slot="${slot}"][data-act="auto-next"]`).addEventListener('click', async () => {
        await autoSearchNext(view);
        drawTplPreview();
        updateAutoStatus(view);
      });
      document.querySelector(`button[data-slot="${slot}"][data-act="auto-run"]`).addEventListener('click', async () => {
        const btn = get('autoRunBtn' + slot);
        if (view.autoRunning) {
          view.autoRunning = false;
          btn.textContent = 'Run';
        } else {
          btn.textContent = 'Stop';
          await runAutoTrack(view);
          btn.textContent = 'Run';
          drawTplPreview();
          updateAutoStatus(view);
        }
      });
    }

    document.getElementById('knownDist' + view.slot).addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isFinite(v) || v <= 0) { e.target.value = view.scaleMeters; return; }
      view.scaleMeters = v;
      if (view.scalePixelDistance > 0) {
        view.scale = view.scalePixelDistance / v;
        log(`相機 ${view.slot}: 已知距離改為 ${v} m → 新比例 ${view.scale.toFixed(2)} px/m`);
        updateFrameLabel(view);
      } else {
        toast(`相機 ${view.slot}: 尚未做兩點校正,無法計算比例。請先用「比例尺」工具點兩點。`, 'warn');
      }
    });
  }

  function togglePlay(view) {
    if (view.playing) {
      view.playing = false;
      clearInterval(view.playTimer);
      view.playTimer = null;
      return;
    }
    if (!view.frames.length) return;
    view.playing = true;
    view.playTimer = setInterval(() => {
      const next = view.currentFrame + 1;
      if (next >= view.frames.length) {
        clearInterval(view.playTimer);
        view.playing = false;
        return;
      }
      showFrame(view, next);
    }, 1000 / Math.max(1, view.fps));
  }

  // ---------- Video loading ----------
  async function loadVideo(slot) {
    if (!desktop) { toast('需在 Electron 環境執行', 'error'); return; }
    showProgress(slot, 0, '選擇檔案…');
    const result = await desktop.openVideo(slot);
    if (result?.canceled) { hideProgress(slot); return; }
    if (!result?.ok) {
      toast('影片載入失敗: ' + (result?.message || '未知錯誤'), 'error');
      hideProgress(slot);
      return;
    }
    const view = viewBySlot(slot);
    view.frames = result.frames;
    view.framePaths = result.framesAbs || [];
    view.frameCount = result.frameCount;
    view.fps = result.fps || 30;
    view.videoName = result.name;
    view.videoPath = result.originalPath;
    view.currentFrame = 0;
    view.zoom = 1;
    view.imgCache.clear();
    setActiveVideoView(view);
    document.getElementById('fps' + slot).value = view.fps.toFixed(2);
    document.getElementById('empty' + slot).style.display = 'none';
    hideProgress(slot);
    log(`相機 ${slot} 載入: ${view.videoName} (${view.frameCount} 幀, ${view.fps.toFixed(2)} fps)`);
    await showFrame(view, 0);
  }

  function showProgress(slot, percent, msg) {
    const bar = document.getElementById('progress' + slot);
    bar.classList.add('active');
    bar.querySelector('.progress-fill').style.width = percent + '%';
    bar.querySelector('.progress-label').textContent = msg || '';
  }
  function hideProgress(slot) {
    document.getElementById('progress' + slot).classList.remove('active');
  }

  if (desktop) {
    desktop.onProgress((p) => {
      if (p && p.slot) showProgress(p.slot, p.percent, p.message);
      if (p && p.percent >= 100) setTimeout(() => hideProgress(p.slot), 500);
    });
  }

  // ---------- Top toolbar ----------
  document.querySelectorAll('.topbar-actions [data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.action;
      if (act === 'open-A') loadVideo('A');
      else if (act === 'open-B') loadVideo('B');
      else if (act === 'run-fusion') runFusion();
      else if (act === 'toggle-plane-mode') toggleApproxPlaneMode();
      else if (act === 'show-3d') {
        document.querySelector('.tab[data-tab="plot3d"]').click();
      } else if (act === 'export') exportBundle();
      else if (act === 'save') saveProject();
      else if (act === 'open-project') openProject();
      else if (act === 'open-demo') openDemoModal();
      else if (act === 'lang-toggle') setLang(currentLang === 'zh' ? 'en' : 'zh');
      else if (act === 'undo') undo();
      else if (act === 'redo') redo();
      else if (act === 'theme-toggle') toggleTheme();
      else if (act === 'show-help') showShortcutsHelp();
    });
  });

  // ---------- Demo generator ----------
  function populateDemoSceneSelect() {
    const select = document.getElementById('demoScene');
    if (!select || !Demo) return;
    select.innerHTML = '';
    for (const s of Demo.listScenes()) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = currentLang === 'en' ? s.nameEn : s.name;
      opt.dataset.desc = currentLang === 'en' ? s.descEn : s.desc;
      select.appendChild(opt);
    }
    select.value = 'helix_drop';
    updateDemoSceneDesc();
    select.addEventListener('change', updateDemoSceneDesc);
  }
  // Re-label demo scene options after a language switch (keeps current selection).
  function refreshDemoSceneLang() {
    const select = document.getElementById('demoScene');
    if (!select || !Demo || !select.options.length) return;
    const scenes = Demo.listScenes();
    Array.from(select.options).forEach(opt => {
      const s = scenes.find(x => x.id === opt.value);
      if (!s) return;
      opt.textContent = currentLang === 'en' ? s.nameEn : s.name;
      opt.dataset.desc = currentLang === 'en' ? s.descEn : s.desc;
    });
    updateDemoSceneDesc();
  }
  function updateDemoSceneDesc() {
    const select = document.getElementById('demoScene');
    const desc = select.options[select.selectedIndex]?.dataset.desc || '';
    document.getElementById('demoSceneDesc').textContent = desc;
  }

  function openDemoModal() {
    if (!Demo) { toast('Demo 模組未載入', 'error'); return; }
    document.getElementById('demoProgress').textContent = '';
    document.getElementById('demoModal').hidden = false;
  }
  function closeDemoModal() {
    document.getElementById('demoModal').hidden = true;
  }

  async function generateDemo() {
    if (!desktop) { toast('需在 Electron 環境執行', 'error'); return; }
    const sceneId = document.getElementById('demoScene').value;
    const fps = parseInt(document.getElementById('demoFps').value, 10);
    const duration = parseFloat(document.getElementById('demoDuration').value);
    const [w, h] = document.getElementById('demoRes').value.split('x').map(Number);
    const distance = parseFloat(document.getElementById('demoDistance').value);
    const ballRadius = parseFloat(document.getElementById('demoBall').value);
    const noise = parseFloat(document.getElementById('demoNoise').value);
    const progressEl = document.getElementById('demoProgress');
    const generateBtn = document.querySelector('[data-act="generate-demo"]');
    generateBtn.disabled = true;

    try {
      progressEl.textContent = `渲染中… (${duration}s × ${fps}fps × 2 cameras)`;
      const data = await Demo.generate(
        { sceneId, fps, duration, distance, width: w, height: h, ballRadius, noise },
        ({ frame, total }) => {
          progressEl.textContent = `渲染中… frame ${frame} / ${total}`;
        }
      );
      progressEl.textContent = '寫入檔案 + FFmpeg 編碼中…';
      const truthCSV = Demo.buildTruthCSV(data.truth, data.fps, data.syncFrame, data.sceneId, data.sceneName, data.cameraDistance);
      const result = await desktop.saveDemo({
        sceneId: data.sceneId,
        defaultName: `demo_${data.sceneId}`,
        fps: data.fps,
        framesA: data.framesA,
        framesB: data.framesB,
        truthCSV,
      });
      if (result?.canceled) {
        progressEl.textContent = '已取消';
        return;
      }
      if (result?.ok) {
        log('示範資料已輸出:\n  ' + result.files.join('\n  '));
        toast(`示範影片產生完成 (${result.files.length} 檔)。請用「載入相機 A/B」匯入測試。`, 'good');
        progressEl.textContent = '完成: ' + result.files.map(p => p.split(/[\\/]/).pop()).join(', ');
        document.getElementById('syncA').value = data.syncFrame;
        document.getElementById('syncB').value = data.syncFrame;
        viewA.syncFrame = data.syncFrame;
        viewB.syncFrame = data.syncFrame;
      } else {
        toast('產生失敗: ' + (result?.message || ''), 'error');
        progressEl.textContent = '失敗: ' + (result?.message || '');
      }
    } catch (err) {
      toast('產生失敗: ' + err.message, 'error');
      progressEl.textContent = '失敗: ' + err.message;
    } finally {
      generateBtn.disabled = false;
    }
  }

  document.querySelectorAll('[data-act="close-demo"]').forEach(b => b.addEventListener('click', closeDemoModal));
  document.querySelector('[data-act="generate-demo"]').addEventListener('click', generateDemo);
  populateDemoSceneSelect();

  if (desktop && desktop.onDemoProgress) {
    desktop.onDemoProgress((p) => {
      const el = document.getElementById('demoProgress');
      if (!el) return;
      if (p.stage === 'writeFrames') el.textContent = `寫入幀 (${p.slot || ''}) ${p.current}/${p.total}`;
      else if (p.stage === 'encode') el.textContent = `FFmpeg 編碼相機 ${p.slot}…`;
      else if (p.stage === 'done') el.textContent = '完成!';
    });
  }

  document.querySelectorAll('[data-act="close-doc"]').forEach(b => b.addEventListener('click', () => {
    document.getElementById('docModal').hidden = true;
  }));
  document.querySelector('[data-act="confirm-scale"]').addEventListener('click', confirmScale);
  document.querySelectorAll('[data-act="close-scale"]').forEach(b => b.addEventListener('click', closeScaleModal));
  document.getElementById('scaleInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmScale();
    if (e.key === 'Escape') closeScaleModal();
  });

  // ---------- Export bundle ----------
  async function exportBundle() {
    if (!desktop) { toast('需在 Electron 環境執行', 'error'); return; }
    if (!lastFusion) { toast('尚未執行融合,無法匯出', 'warn'); return; }
    const csv = Exporter.buildCSV(lastFusion.fused, lastFusion.params, lastFusion.quality, {
      videoA: viewA.videoPath, videoB: viewB.videoPath,
      fpsA: viewA.fps, fpsB: viewB.fps,
      syncA: viewA.syncFrame, syncB: viewB.syncFrame,
    });
    const baseName = 'trajectory_3d';
    const py = Exporter.buildPythonScript(baseName);
    const project = Exporter.buildProjectJSON(
      { ...viewSerializable(viewA) },
      { ...viewSerializable(viewB) },
      lastFusion,
      { exported_at: new Date().toISOString(), planeMode: approxPlaneMode },
    );
    const png = (plot3d.exportPNG() || '').split(',')[1] || '';
    const png4 = (plot3d.exportFourViews() || '').split(',')[1] || '';
    const result = await desktop.exportBundle({
      defaultName: baseName,
      csv, python: py, png, png4, project,
    });
    if (result?.canceled) return;
    if (result?.ok) {
      log('已匯出檔案:\n  ' + result.files.join('\n  '));
      toast(`匯出完成 (${result.files.length} 個檔案)`, 'good');
    } else {
      toast('匯出失敗: ' + (result?.message || ''), 'error');
    }
  }

  function viewSerializable(view) {
    return {
      slot: view.slot,
      name: view.videoName,
      path: view.videoPath,
      fps: view.fps,
      frameCount: view.frameCount,
      calibration: {
        origin: view.origin,
        scale: view.scale,
        scalePixelDistance: view.scalePixelDistance,
        scaleMeters: view.scaleMeters,
      },
      syncFrame: view.syncFrame,
      track: view.track,
    };
  }

  async function saveProject() {
    if (!desktop) { toast('需在 Electron 環境執行', 'error'); return; }
    const content = Exporter.buildProjectJSON(
      viewSerializable(viewA),
      viewSerializable(viewB),
      lastFusion,
      { planeMode: approxPlaneMode },
    );
    const result = await desktop.saveProject({ content, defaultName: 'project.motionlab3d' });
    if (result?.canceled) return;
    if (result?.ok) {
      log('專案已存於 ' + result.path);
      toast('專案已儲存', 'good');
    } else {
      toast('儲存失敗: ' + (result?.message || ''), 'error');
    }
  }

  async function openProject() {
    if (!desktop) { toast('需在 Electron 環境執行', 'error'); return; }
    const result = await desktop.openProject();
    if (result?.canceled) return;
    if (!result?.ok) { toast('開啟失敗: ' + (result?.message || ''), 'error'); return; }
    try {
      const data = Exporter.loadProjectJSON(result.text);
      applyProject(data);
      log('已開啟專案: ' + result.path);
      toast('專案已載入。請視需要重新載入兩支影片。', 'good');
    } catch (err) {
      toast('專案格式錯誤: ' + err.message, 'error');
    }
  }

  function applyProject(data) {
    if (data.videoA) {
      viewA.videoName = data.videoA.name || '';
      viewA.videoPath = data.videoA.path || '';
      viewA.fps = data.videoA.fps || 30;
      viewA.frameCount = data.videoA.frameCount || 0;
    }
    if (data.videoB) {
      viewB.videoName = data.videoB.name || '';
      viewB.videoPath = data.videoB.path || '';
      viewB.fps = data.videoB.fps || 30;
      viewB.frameCount = data.videoB.frameCount || 0;
    }
    if (data.calibrationA) {
      viewA.origin = data.calibrationA.origin || null;
      viewA.scale = data.calibrationA.scale || null;
      viewA.scalePixelDistance = data.calibrationA.scalePixelDistance || 0;
      viewA.scaleMeters = data.calibrationA.scaleMeters || 1.0;
    }
    if (data.calibrationB) {
      viewB.origin = data.calibrationB.origin || null;
      viewB.scale = data.calibrationB.scale || null;
      viewB.scalePixelDistance = data.calibrationB.scalePixelDistance || 0;
      viewB.scaleMeters = data.calibrationB.scaleMeters || 1.0;
    }
    viewA.syncFrame = data.syncFrameA || 0;
    viewB.syncFrame = data.syncFrameB || 0;
    viewA.track = (data.trackA || []).map(p => ({ frame: p.frame, px: p.px, py: p.py }));
    viewB.track = (data.trackB || []).map(p => ({ frame: p.frame, px: p.px, py: p.py }));
    setApproxPlaneMode(!!(data.meta && data.meta.planeMode));
    document.getElementById('fpsA').value = viewA.fps.toFixed(2);
    document.getElementById('fpsB').value = viewB.fps.toFixed(2);
    document.getElementById('syncA').value = viewA.syncFrame;
    document.getElementById('syncB').value = viewB.syncFrame;
    document.getElementById('knownDistA').value = viewA.scaleMeters;
    document.getElementById('knownDistB').value = viewB.scaleMeters;
    updateFrameLabel(viewA);
    updateFrameLabel(viewB);
    drawOverlay(viewA);
    drawOverlay(viewB);
  }

  // ---------- Doc modal ----------
  async function openDoc(name) {
    const titles = {
      Z_AXIS_FUSION: 'Z 軸融合運算原理',
      PYTHON_SCRIPT_USAGE: 'Python 腳本使用說明',
    };
    document.getElementById('docTitle').textContent = titles[name] || name;
    let text = desktop ? await desktop.readDoc(name) : '';
    if (!text) text = '(找不到文件,請確認 docs/ 目錄)';
    document.getElementById('docBody').innerHTML = renderMarkdown(text);
    document.getElementById('docModal').hidden = false;
  }

  function renderMarkdown(md) {
    const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = md.split('\n');
    const out = [];
    let inCode = false, codeBuf = [];
    for (const raw of lines) {
      if (raw.trim().startsWith('```')) {
        if (inCode) {
          out.push('<pre>' + escape(codeBuf.join('\n')) + '</pre>');
          codeBuf = []; inCode = false;
        } else { inCode = true; }
        continue;
      }
      if (inCode) { codeBuf.push(raw); continue; }
      if (/^#{1,6}\s/.test(raw)) {
        const level = raw.match(/^#+/)[0].length;
        out.push(`<h${level}>${escape(raw.replace(/^#+\s/, ''))}</h${level}>`);
      } else if (/^\s*[-*]\s/.test(raw)) {
        out.push('<li>' + inlineMd(escape(raw.replace(/^\s*[-*]\s/, ''))) + '</li>');
      } else if (raw.trim() === '') {
        out.push('<br>');
      } else {
        out.push('<p>' + inlineMd(escape(raw)) + '</p>');
      }
    }
    if (inCode) out.push('<pre>' + escape(codeBuf.join('\n')) + '</pre>');
    return out.join('\n');
  }
  function inlineMd(s) {
    return s.replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  // ---------- Menu hooks ----------
  if (desktop && desktop.onMenu) {
    desktop.onMenu('menu:open-video', (slot) => loadVideo(slot));
    desktop.onMenu('menu:undo', undo);
    desktop.onMenu('menu:redo', redo);
    desktop.onMenu('menu:run-fusion', runFusion);
    desktop.onMenu('menu:show-3d', () => document.querySelector('.tab[data-tab="plot3d"]').click());
    desktop.onMenu('menu:export', exportBundle);
    desktop.onMenu('menu:save', saveProject);
    desktop.onMenu('menu:open-project', openProject);
    desktop.onMenu('menu:show-doc', (name) => openDoc(name));
    desktop.onMenu('menu:open-demo', openDemoModal);
    desktop.onMenu('menu:show-help', showShortcutsHelp);
    desktop.onMenu('menu:zoom-in', () => zoomVideoBy(activeVideoView, 1.25));
    desktop.onMenu('menu:zoom-out', () => zoomVideoBy(activeVideoView, 0.8));
    desktop.onMenu('menu:zoom-reset', () => setVideoZoom(activeVideoView, 1));
    desktop.onMenu('menu:toggle-theme', () => {
      const cur = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
      document.body.dataset.theme = cur;
      desktop.setTheme(cur);
      plot3d.render();
    });
  }

  // ---------- Camera layout switcher (split / solo A / solo B) ----------
  // Hiding a pane changes the visible stage size, so redraw frames after switching.
  let camLayout = 'split';
  function setCamLayout(layout) {
    camLayout = layout;
    const ws = document.getElementById('workspace');
    if (!ws) return;
    ws.classList.toggle('solo-A', layout === 'A');
    ws.classList.toggle('solo-B', layout === 'B');
    document.querySelectorAll('#camTabs .cam-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === layout);
    });
    // Re-fit canvases to the new stage size (next frame, after layout settles).
    requestAnimationFrame(() => {
      if (viewA.img) { drawFrame(viewA); drawOverlay(viewA); }
      if (viewB.img) { drawFrame(viewB); drawOverlay(viewB); }
    });
    // Keep keyboard/menu zoom targeting the visible camera.
    if (layout === 'A') setActiveVideoView(viewA);
    if (layout === 'B') setActiveVideoView(viewB);
    // Remember the choice across sessions.
    if (desktop && desktop.setPrefs) desktop.setPrefs({ camLayout: layout });
  }
  function cycleCamLayout() {
    const order = ['split', 'A', 'B'];
    setCamLayout(order[(order.indexOf(camLayout) + 1) % order.length]);
  }
  (function setupCamTabs() {
    const tabs = document.getElementById('camTabs');
    if (!tabs) return;
    tabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.cam-tab');
      if (btn) setCamLayout(btn.dataset.layout);
    });
  })();

  // ---------- Resizable bottom panel ----------
  (function setupRowResizer() {
    const handle = document.getElementById('rowResizer');
    if (!handle) return;
    let dragging = false;
    let startY = 0;
    let startBottomPx = 0;
    const minBottom = 120;
    const minTop = 240;
    function getCurrentBottom() {
      const tpl = document.body.style.gridTemplateRows;
      if (tpl) {
        const m = tpl.match(/(\d+)px(?=\s+24px\s*$)/);
        if (m) return parseInt(m[1], 10);
      }
      return 280;
    }
    function applyBottom(px) {
      document.body.style.gridTemplateRows = `var(--topbar-height) 30px 1fr 5px ${px}px 24px`;
      if (lastFusion) plot3d.render();
      if (viewA.img) { drawFrame(viewA); drawOverlay(viewA); }
      if (viewB.img) { drawFrame(viewB); drawOverlay(viewB); }
    }
    handle.addEventListener('mousedown', (e) => {
      dragging = true;
      startY = e.clientY;
      startBottomPx = getCurrentBottom();
      handle.classList.add('dragging');
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      const topbar = document.querySelector('.topbar');
      const topbarH = topbar ? topbar.offsetHeight : 64;
      const totalH = window.innerHeight - topbarH - 30 - 24 - 5;
      let newBottom = startBottomPx - dy;
      newBottom = Math.max(minBottom, Math.min(totalH - minTop, newBottom));
      applyBottom(newBottom);
    });
    window.addEventListener('mouseup', () => {
      if (dragging) {
        dragging = false;
        handle.classList.remove('dragging');
      }
    });
  })();

  // ---------- Init ----------
  wireViewControls(viewA);
  wireViewControls(viewB);

  if (desktop) {
    desktop.runtimeInfo().then(info => {
      document.getElementById('statusFfmpeg').textContent = `FFmpeg: ${info.ffmpegPath ? '✓' : t('ffmpegMissing')}`;
      document.getElementById('statusVersion').textContent = `v${info.appVersion}`;
    });
    desktop.getPrefs().then(prefs => {
      if (prefs.theme) {
        document.body.dataset.theme = prefs.theme;
        plot3d.render();
      }
      if (prefs.lang) {
        setLang(prefs.lang);
      } else {
        applyI18n();
      }
      if (prefs.camLayout && ['split', 'A', 'B'].includes(prefs.camLayout)) {
        setCamLayout(prefs.camLayout);
      }
    });
  }

  window.addEventListener('resize', () => {
    if (viewA.img) drawFrame(viewA), drawOverlay(viewA);
    if (viewB.img) drawFrame(viewB), drawOverlay(viewB);
  });

  // ---------- Global keyboard shortcuts ----------
  function isInputFocused() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
  }
  function clearCurrentFrameTracks() {
    let any = false;
    if (viewA.frames.length) {
      const i = viewA.track.findIndex(p => p.frame === viewA.currentFrame);
      if (i >= 0) { viewA.track.splice(i, 1); any = true; }
    }
    if (viewB.frames.length) {
      const i = viewB.track.findIndex(p => p.frame === viewB.currentFrame);
      if (i >= 0) { viewB.track.splice(i, 1); any = true; }
    }
    if (any) {
      drawOverlay(viewA); drawOverlay(viewB);
      updateFrameLabel(viewA); updateFrameLabel(viewB);
    }
  }
  function stepBoth(delta) {
    if (viewA.frames.length) showFrame(viewA, viewA.currentFrame + delta);
    if (viewB.frames.length) showFrame(viewB, viewB.currentFrame + delta);
  }
  function togglePlayBoth() {
    if (viewA.frames.length) togglePlay(viewA);
    if (viewB.frames.length) togglePlay(viewB);
  }

  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog.ml-smart[open]')) return;
    // Esc closes any open modal
    if (e.key === 'Escape') {
      ['docModal', 'scaleModal', 'demoModal', 'helpModal'].forEach(id => {
        const m = document.getElementById(id);
        if (m && !m.hidden) m.hidden = true;
      });
      return;
    }
    // Don't intercept while typing in inputs
    if (isInputFocused()) return;

    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();

    if (ctrl && !e.shiftKey && !e.altKey) {
      if (k === 'z') { e.preventDefault(); undo(); return; }
      if (k === 'y') { e.preventDefault(); redo(); return; }
      if (k === 's') { e.preventDefault(); saveProject(); return; }
      if (k === 'o') { e.preventDefault(); openProject(); return; }
      if (k === 'e') { e.preventDefault(); exportBundle(); return; }
      if (k === 't') { e.preventDefault(); toggleTheme(); return; }
      if (k === '=' || k === '+') { e.preventDefault(); zoomVideoBy(activeVideoView, 1.25); return; }
      if (k === '-') { e.preventDefault(); zoomVideoBy(activeVideoView, 0.8); return; }
      if (k === '0') { e.preventDefault(); setVideoZoom(activeVideoView, 1); return; }
      if (k === 'l') { e.preventDefault(); setLang(currentLang === 'zh' ? 'en' : 'zh'); return; }
      if (k === '1') { e.preventDefault(); loadVideo('A'); return; }
      if (k === '2') { e.preventDefault(); loadVideo('B'); return; }
    }
    if (ctrl && e.shiftKey && k === 'z') { e.preventDefault(); redo(); return; }

    if (e.key === 'F1' || e.key === '?') { e.preventDefault(); showShortcutsHelp(); return; }
    if (e.key === 'F4') { e.preventDefault(); openDemoModal(); return; }
    if (e.key === 'F5') { e.preventDefault(); runFusion(); return; }
    if (e.key === 'F6') { e.preventDefault(); document.querySelector('.tab[data-tab="plot3d"]').click(); return; }
    if (e.key === 'F7') { e.preventDefault(); toggleApproxPlaneMode(); return; }

    if (e.key === 'Tab' && !ctrl && !e.shiftKey && !e.altKey) { e.preventDefault(); cycleCamLayout(); return; }
    if (e.code === 'Space') { e.preventDefault(); togglePlayBoth(); return; }
    if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); stepBoth(10); return; }
    if (e.key === 'ArrowLeft' && e.shiftKey)  { e.preventDefault(); stepBoth(-10); return; }
    if (e.key === 'Home') { e.preventDefault(); if (viewA.frames.length) showFrame(viewA, 0); if (viewB.frames.length) showFrame(viewB, 0); return; }
    if (e.key === 'End')  { e.preventDefault(); if (viewA.frames.length) showFrame(viewA, viewA.frames.length - 1); if (viewB.frames.length) showFrame(viewB, viewB.frames.length - 1); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); if (viewA.frames.length) showFrame(viewA, viewA.currentFrame + 1); return; }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); if (viewA.frames.length) showFrame(viewA, viewA.currentFrame - 1); return; }
    if (k === 'd') { if (viewB.frames.length) showFrame(viewB, viewB.currentFrame + 1); return; }
    if (k === 'j') { if (viewB.frames.length) showFrame(viewB, viewB.currentFrame - 1); return; }
    if (k === 'a') { if (viewA.frames.length) showFrame(viewA, viewA.currentFrame - 1); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); recordHistory(); clearCurrentFrameTracks(); return; }

    // Auto-track shortcuts (only when not typing in inputs)
    // T = capture template (both cameras), N = next frame (both), R = run/stop (both)
    if (k === 't' && !ctrl) {
      e.preventDefault();
      // For each view that has a tracked point on the current frame, capture template
      // immediately (no need to enter mark mode). Useful when you have already
      // manually tracked a few frames and want to seed Auto Track quickly.
      let any = false;
      [viewA, viewB].forEach(v => {
        if (v.frames.length && v.track.find(p => p.frame === v.currentFrame)) {
          if (captureTemplate(v)) {
            any = true;
            const c = document.getElementById('autoTplPreview' + v.slot);
            if (c && v.autoTemplate) {
              c.width = v.autoTemplate.width;
              c.height = v.autoTemplate.height;
              c.getContext('2d').putImageData(v.autoTemplate, 0, 0);
            }
            updateAutoStatus(v);
          }
        }
      });
      if (!any) toast('No tracked point on current frame. Use the "★ Mark template" button in the Auto Track tab.', 'warn');
      else toast('Templates captured (T)', 'good');
      document.querySelector('.tab[data-tab="auto"]').click();
      return;
    }
    if (k === 'n' && !ctrl) {
      e.preventDefault();
      [viewA, viewB].forEach(v => { if (v.autoTemplate) autoSearchNext(v); });
      return;
    }
    if (k === 'r' && !ctrl) {
      e.preventDefault();
      [viewA, viewB].forEach(v => { if (v.autoTemplate) runAutoTrack(v); });
      return;
    }
  });

  function invalidateFusion() {
    if (!lastFusion) return;
    lastFusion = null;
    plot3d.setData([]);
    populateDataTable([]);
    for (const id of ['SyncDiff', 'Alpha', 'Beta', 'Scale', 'Offset', 'Resid', 'Common']) {
      document.getElementById('kpi' + id).textContent = '—';
    }
    document.getElementById('fusionQuality').textContent = t('fusionInit');
    document.getElementById('statusFusion').textContent = t('statusFusionIdle');
  }

  function smartTrack3D(view, peer) {
    const en = currentLang === 'en';
    if (view.frames.length < 3) return toast(en ? 'Load a clip of at least three frames.' : '請先載入至少三幀的影片。', 'warn');
    if (view.autoRunning || peer.autoRunning) return toast(en ? 'Stop Auto Track first.' : '請先停止自動追蹤。', 'warn');
    for (const v of [view, peer]) if (v.playing) togglePlay(v);
    const urls = view.frames;
    const points = view.track.map(p => ({ frame: p.frame, x: p.px, y: p.py }));
    MotionLabSmartPanel.open({
      en, name: (en ? 'Camera ' : '相機 ') + view.slot, peer: peer.slot,
      first: 0, last: urls.length - 1, current: view.currentFrame, step: 1, urls, points,
      guide: MotionLabSmart.cameraGuide(view, peer),
      commit(samples) {
        if (view.frames !== urls) return toast(en ? 'Source changed.' : '來源已變更。', 'warn');
        recordHistory();
        const existing = new Set(view.track.map(p => p.frame));
        for (const p of samples) {
          if (!existing.has(p.frame)) view.track.push({ frame: p.frame, px: p.x, py: p.y });
        }
        view.track.sort((a, b) => a.frame - b.frame);
        invalidateFusion();
        drawOverlay(view);
        updateFrameLabel(view);
        const msg = en ? `Added ${samples.length} points. Run fusion again.` : `新增 ${samples.length} 點，請重新執行 3D 融合。`;
        log(view.slot + ' · ' + msg);
        toast(msg, 'good');
      },
    });
  }
  document.getElementById('smartA').onclick = () => smartTrack3D(viewA, viewB);
  document.getElementById('smartB').onclick = () => smartTrack3D(viewB, viewA);

  log('MotionLab 3D Workbench 已啟動');
})();
